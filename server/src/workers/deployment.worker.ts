import { setTimeout as sleep } from 'node:timers/promises';
import { claimBuildJob, leaseSeconds } from '../repositories/build-queue';
import { db } from '../config/db';
import { claimExecution } from '../repositories/build-execution';
import { loadBuildStack, stackOutputs, type BuildStack } from '../integrations/aws/build-stack';
import { receiveDeliveries } from './github.worker';
import { reportDeployment } from '../integrations/github/status';
import { executeBuild } from './execute-build';
import { withLease } from './lease';
import { prepareBuild } from './prepare-build';
import { claimPublication } from '../repositories/publication-queue';
import { publish } from './publish';
import { projectSourceDirectory } from '../services/source-files';

const pollMs = 2000;
const recoveryMs = leaseSeconds * 1000 / 3;
const shutdown = new AbortController();

process.on('SIGINT', () => shutdown.abort());
process.on('SIGTERM', () => shutdown.abort());

function reportError(error: unknown) {
  const cause = error instanceof Error ? error.cause ?? error : error;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : 'unknown';
  const kind = cause instanceof Error ? cause.name : cause?.constructor?.name;
  console.error('Deployment worker error', kind, code);
}

async function processNext(stack: BuildStack | null, recover: boolean, signal: AbortSignal) {
  if (stack) {
    const pending = await claimPublication(null);
    if (pending) return withLease(pending, signal, active => publish(pending, stack.Bucket, active));
  }
  let build = stack && await claimExecution(null);
  if (!build) {
    const job = await claimBuildJob('queued') ?? (recover ? await claimBuildJob('expired') : null);
    if (!job) return 'idle';
    console.info('Preparing', job.deploymentId, 'attempt', job.attempts);
    const source = projectSourceDirectory(job.projectId);
    const outcome = await withLease(job, signal, active => prepareBuild(job, source, active));
    if (outcome !== 'prepared' || signal.aborted) return 'failed';
    build = stack && await claimExecution(job.deploymentId);
  }
  if (!build || !stack) return 'prepared';
  const outcome = await withLease(build, signal, active => executeBuild(build, stack, active));
  if (outcome !== 'succeeded' || signal.aborted) return outcome;
  const job = await claimPublication(build.deploymentId);
  if (!job) return outcome;
  return withLease(job, signal, active => publish(job, stack.Bucket, active));
}

async function run(once: boolean, signal: AbortSignal) {
  if (process.env.MARCEL_DEPLOYMENT_QUEUE_URL) {
    console.error('Cloud orchestration is enabled. Disable the queue before starting a local worker.');
    process.exitCode = 1;
    return;
  }
  const name = process.env.MARCEL_BUILD_STACK;
  const stack = name ? await loadBuildStack(name) : null;
  const hosting = stack && process.env.MARCEL_HOSTING_STACK;
  if (hosting && !once) {
    const { Events } = await stackOutputs(hosting);
    if (!Events) throw new Error('Missing GitHub queue.');
    void receiveDeliveries(Events, signal);
    let active = false;
    const reporter = setInterval(async () => {
      if (active || signal.aborted) return;
      active = true;
      await reportDeployment().catch(reportError);
      active = false;
    }, 5000);
    signal.addEventListener('abort', () => clearInterval(reporter), { once: true });
  }
  console.info(stack ? 'Fargate builds enabled' : 'Source preparation only');
  let recoverAt = 0;
  let retryMs = pollMs;
  while (!signal.aborted) {
    let delay = pollMs;
    try {
      const now = performance.now();
      const outcome = await processNext(stack, now >= recoverAt, signal);
      if (once) {
        if (!outcome || outcome === 'failed') process.exitCode = 1;
        return;
      }
      retryMs = pollMs;
      if (outcome !== 'idle') continue;
      if (now >= recoverAt) recoverAt = now + recoveryMs;
    } catch (error) {
      reportError(error);
      if (once) {
        process.exitCode = 1;
        return;
      }
      delay = retryMs;
      retryMs = Math.min(retryMs * 2, recoveryMs);
    }
    await sleep(delay, undefined, { signal }).catch(error => {
      if (!signal.aborted) throw error;
    });
  }
}

db.$client.on('error', reportError);
try {
  console.info('Deployment worker started');
  await run(process.argv.includes('--once'), shutdown.signal);
} catch (error) {
  reportError(error);
  process.exitCode = 1;
} finally {
  await db.$client.end();
  if (process.argv.includes('--once')) process.exit(process.exitCode ?? 0);
}

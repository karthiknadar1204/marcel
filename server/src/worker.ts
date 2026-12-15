import { setTimeout as sleep } from 'node:timers/promises';
import { claimBuildJob, leaseSeconds, renewBuildLeases, type BuildLease } from './build-queue';
import { db } from './config/db';

const pollMs = 2000;
const heartbeatMs = leaseSeconds * 1000 / 3;
const shutdown = new AbortController();

process.on('SIGINT', () => shutdown.abort());
process.on('SIGTERM', () => shutdown.abort());

function reportError(error: unknown) {
  const cause = error instanceof Error ? error.cause ?? error : error;
  const code = cause instanceof Error && 'code' in cause ? cause.code : 'unknown';
  console.error('Deployment worker database error', code);
}

async function run(once: boolean, signal: AbortSignal) {
  let leases: BuildLease[] = [];
  let renewAt = 0;
  let recoverAt = 0;
  let retryMs = pollMs;
  while (!signal.aborted) {
    let delay = pollMs;
    try {
      const now = performance.now();
      if (now >= renewAt) {
        leases = await renewBuildLeases(leases);
        renewAt = now + heartbeatMs;
      }

      if (signal.aborted) return;
      let job = await claimBuildJob('queued');
      if (!job && now >= recoverAt && !signal.aborted) {
        job = await claimBuildJob('expired');
        if (!job) recoverAt = now + heartbeatMs;
      }
      if (job) {
        leases.push(job);
        console.info('Preparing', job.deploymentId, 'attempt', job.attempts);
      }
      if (once) return;
      retryMs = pollMs;
      if (job) continue;
    } catch (error) {
      reportError(error);
      if (once) {
        process.exitCode = 1;
        return;
      }
      delay = retryMs;
      retryMs = Math.min(retryMs * 2, heartbeatMs);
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
} finally {
  await db.$client.end();
}

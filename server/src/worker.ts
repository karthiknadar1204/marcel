import { setTimeout as sleep } from 'node:timers/promises';
import { claimBuildJob, leaseSeconds } from './build-queue';
import { db } from './config/db';
import { prepareBuild } from './prepare-build';
import { projectSourceDirectory } from './source-files';

const pollMs = 2000;
const recoveryMs = leaseSeconds * 1000 / 3;
const shutdown = new AbortController();

process.on('SIGINT', () => shutdown.abort());
process.on('SIGTERM', () => shutdown.abort());

function reportError(error: unknown) {
  const cause = error instanceof Error ? error.cause ?? error : error;
  const code = cause instanceof Error && 'code' in cause ? cause.code : 'unknown';
  console.error('Deployment worker database error', code);
}

async function run(once: boolean, signal: AbortSignal) {
  let recoverAt = 0;
  let retryMs = pollMs;
  while (!signal.aborted) {
    let delay = pollMs;
    try {
      const now = performance.now();
      let job = await claimBuildJob('queued');
      if (!job && now >= recoverAt && !signal.aborted) {
        job = await claimBuildJob('expired');
        if (!job) recoverAt = now + recoveryMs;
      }
      if (job) {
        console.info('Preparing', job.deploymentId, 'attempt', job.attempts);
        const outcome = await prepareBuild(job, projectSourceDirectory(job.projectId), signal);
        if (once && outcome !== 'prepared') process.exitCode = 1;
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
} finally {
  await db.$client.end();
}

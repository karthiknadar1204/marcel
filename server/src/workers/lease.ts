import { setTimeout as sleep } from 'node:timers/promises';
import { leaseSeconds, renewBuildLease, type BuildLease } from '../repositories/build-queue';

async function heartbeat(job: BuildLease, controller: AbortController) {
  const { signal } = controller;
  let failures = 0;
  try {
    while (!signal.aborted) {
      await sleep(failures ? 2000 : leaseSeconds * 1000 / 3, undefined, { signal });
      const renewed = await renewBuildLease(job).catch(error => {
        if (++failures >= 3) throw error;
        console.warn('Retrying lease renewal', job.deploymentId);
        return null;
      });
      if (renewed === null) continue;
      failures = 0;
      if (!renewed) controller.abort();
    }
  } catch (error) {
    if (signal.aborted) return;
    controller.abort();
    return { error };
  }
}

export async function withLease<T>(job: BuildLease, shutdown: AbortSignal, operation: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, shutdown]);
  const renewal = heartbeat(job, controller);
  try {
    return await operation(signal);
  } finally {
    controller.abort();
    const failure = await renewal;
    if (failure) throw failure.error;
  }
}

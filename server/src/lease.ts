import { setTimeout as sleep } from 'node:timers/promises';
import { leaseSeconds, renewBuildLease, type BuildLease } from './build-queue';

async function heartbeat(job: BuildLease, controller: AbortController) {
  const { signal } = controller;
  try {
    while (!signal.aborted) {
      await sleep(leaseSeconds * 1000 / 3, undefined, { signal });
      if (!await renewBuildLease(job)) controller.abort();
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

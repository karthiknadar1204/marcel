import { CloudWatchLogsClient, GetLogEventsCommand, StartLiveTailCommand, ResourceNotFoundException } from '@aws-sdk/client-cloudwatch-logs';
import { buildMessages } from '../repositories/deployment';
import { stripVTControlCharacters } from 'node:util';
import { buildStartMessage, recordBuildLog } from '../repositories/build-execution';
import type { BuildLease } from '../repositories/build-queue';
import { awsConfig } from '../integrations/aws/build-stack';

const limit = 128 * 1024;

function catchUp(logs: CloudWatchLogsClient, lease: BuildLease, logGroupName: string, task: string) {
  const logStreamName = 'build/builder/' + task.split('/').at(-1);
  let saved: string | undefined;
  return async (signal: AbortSignal) => {
    try {
      saved ??= await buildMessages(lease.deploymentId);
      if (saved.length >= limit) return;
      const { events } = await logs.send(new GetLogEventsCommand({
        logGroupName, logStreamName, startFromHead: true, limit: 2000,
      }), { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) });
      if (!events?.length) return;
      const lines = events.map(event => stripVTControlCharacters(event.message ?? '').replaceAll('\0', ''));
      const current = [buildStartMessage, ...lines].join('\n').slice(0, limit);
      if (current === saved || !current.startsWith(saved + '\n')) return;
      const message = current.slice(saved.length + 1);
      await recordBuildLog(lease, message);
      saved = current;
    } catch (error) {
      if (!signal.aborted && !(error instanceof ResourceNotFoundException)) {
        console.warn('Build logs unavailable', lease.deploymentId, error instanceof Error ? error.name : 'unknown');
      }
    }
  };
}

export function followLogs(lease: BuildLease, logGroupName: string, task: string, signal: AbortSignal) {
  const stop = new AbortController();
  const abortSignal = AbortSignal.any([stop.signal, signal]);
  const logs = new CloudWatchLogsClient({ ...awsConfig, maxAttempts: 2 });
  const sync = catchUp(logs, lease, logGroupName, task);
  const group = task.split(':').slice(0, 5).join(':').replace(':ecs:', ':logs:') + ':log-group:' + logGroupName;
  const stream = 'build/builder/' + task.split('/').at(-1);
  const live = async () => {
    const { responseStream } = await logs.send(new StartLiveTailCommand({
      logGroupIdentifiers: [group], logStreamNamePrefixes: [stream],
    }), { abortSignal });
    if (!responseStream) return;
    for await (const packet of responseStream) {
      if (abortSignal.aborted) break;
      if (packet.sessionStart || packet.sessionUpdate?.sessionResults?.length) await sync(abortSignal);
    }
  };
  const tail = live().catch(error => {
    if (!abortSignal.aborted) console.warn('Build stream disconnected', lease.deploymentId, error.name);
  });
  return async () => {
    stop.abort();
    await tail;
    if (!signal.aborted) await sync(signal);
    logs.destroy();
  };
}

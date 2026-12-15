import { CloudWatchLogsClient, GetLogEventsCommand, ResourceNotFoundException } from '@aws-sdk/client-cloudwatch-logs';
import { buildMessages } from '../services/deployment';
import { stripVTControlCharacters } from 'node:util';
import { buildStartMessage } from '../repositories/build-execution';
import { ownsJob, type BuildLease } from '../repositories/build-queue';
import { awsConfig } from '../integrations/aws/build-stack';
import { db } from '../config/db';
import { buildJobs, deploymentEvents } from '../models';

const logs = new CloudWatchLogsClient({ ...awsConfig, maxAttempts: 2 });
const limit = 128 * 1024;

export function followLogs(lease: BuildLease, logGroupName: string, task: string) {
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
      await db.transaction(async tx => {
        const [job] = await tx.select({ deploymentId: buildJobs.deploymentId }).from(buildJobs)
          .where(ownsJob(lease)).for('update');
        if (job) await tx.insert(deploymentEvents).values({ ...job, status: 'building', message });
      });
      saved = current;
    } catch (error) {
      if (!signal.aborted && !(error instanceof ResourceNotFoundException)) {
        console.warn('Build logs unavailable', lease.deploymentId, error instanceof Error ? error.name : 'unknown');
      }
    }
  };
}

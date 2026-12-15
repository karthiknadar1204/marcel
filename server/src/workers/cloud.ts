import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import type { BuildStack } from '../integrations/aws/build-stack';

const mode = process.env.MARCEL_FUNCTION;
const stack: BuildStack = JSON.parse(process.env.MARCEL_BUILD!);
const taskPrefix = process.env.MARCEL_TASK_PREFIX!;
const sqs = z.object({ Records: z.array(z.object({ body: z.string() })).length(1) });
const message = z.object({ deploymentId: z.uuid() });
const stop = z.object({ task: z.string().startsWith(taskPrefix) });
const batch = z.object({ awslogs: z.object({ data: z.string() }) });

async function configure() {
  const keys = ['DATABASE_URL'];
  if (mode !== 'logs' && mode !== 'runtime') keys.push('GITHUB_APP_PRIVATE_KEY');
  if (mode === 'start' || mode === 'publish') keys.push('PROJECT_ENCRYPTION_KEY');
  const prefix = process.env.MARCEL_PARAMETERS!;
  const client = new SSMClient();
  const { Parameters } = await client.send(new GetParametersCommand({
    Names: keys.map(key => prefix + key), WithDecryption: true,
  }));
  for (const key of keys) {
    const value = Parameters?.find(entry => entry.Name === prefix + key)?.Value;
    if (!value) throw new Error('Missing pipeline configuration');
    process.env[key] = value;
  }
  const { db } = await import('../config/db');
  db.$client.on('error', () => console.warn('Neon connection closed'));
}

let configured = false;

async function execute(event: unknown, signal: AbortSignal) {
  if (!configured) {
    await configure();
    configured = true;
  }
  if (mode === 'runtime') {
    const input = batch.parse(event);
    const data = JSON.parse(gunzipSync(Buffer.from(input.awslogs.data, 'base64')).toString());
    if (data.messageType !== 'DATA_MESSAGE' || data.logGroup !== '/marcel/' + process.env.MARCEL_HOSTING_STACK) return;
    const { receiveRuntime } = await import('../repositories/runtime-ingest');
    return receiveRuntime(data.logStream, data.logEvents);
  }
  const jobs = await import('./cloud-build');
  if (mode === 'logs') {
    const input = batch.parse(event);
    const data = JSON.parse(gunzipSync(Buffer.from(input.awslogs.data, 'base64')).toString());
    if (data.messageType === 'CONTROL_MESSAGE') return;
    if (data.logGroup !== stack.LogGroup || !/^build\/builder\/[a-f0-9]{32}$/.test(data.logStream)) return;
    return jobs.receiveLogs(taskPrefix + data.logStream.split('/')[2], stack.LogGroup, signal);
  }
  if (mode === 'publish') {
    if (z.object({ monitor: z.literal(true) }).safeParse(event).success) {
      const { monitorReleases } = await import('../services/rollback');
      return monitorReleases();
    }
    if (z.object({ recover: z.literal(true) }).safeParse(event).success) return jobs.recoverBuilds(stack, signal);
    return jobs.finishTask(stop.parse(event).task, stack, signal);
  }
  const input = JSON.parse(sqs.parse(event).Records[0].body);
  if (mode === 'github') {
    const { handleDelivery } = await import('../services/github-delivery');
    return handleDelivery(input);
  }
  if (mode === 'start') return jobs.startBuild(message.parse(input).deploymentId, stack, signal);
  throw new Error('Unknown worker');
}

export async function handler(event: unknown, context: { callbackWaitsForEmptyEventLoop: boolean; getRemainingTimeInMillis(): number }) {
  context.callbackWaitsForEmptyEventLoop = false;
  try {
    const signal = AbortSignal.timeout(Math.max(1, context.getRemainingTimeInMillis() - 3000));
    await execute(event, signal);
    console.info('Processed', mode);
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    const name = cause instanceof Error ? cause.name : 'unknown';
    const location = cause instanceof Error ? cause.stack?.split('\n').find(line => line.includes('/var/task/'))?.trim() : '';
    console.error('Pipeline failure', mode, name, location);
    throw new Error('Pipeline operation failed');
  }
}

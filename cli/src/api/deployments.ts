import { setTimeout as sleep } from 'node:timers/promises';
import { EventSourceParserStream } from 'eventsource-parser/stream';
import { z } from 'zod';
import { CliError, fail, jsonl, machine, output, progress } from '../output/index.js';
import { api, request } from './client.js';

const status = z.enum(['queued', 'preparing', 'building', 'publishing', 'ready', 'failed', 'canceled']);
const event = z.object({ sequence: z.number(), status, message: z.string().nullable() });
export const summary = z.object({
  id: z.uuid(), status, environment: z.enum(['preview', 'production']),
  branch: z.string(), commitSha: z.string(), createdAt: z.string(),
});
const detail = summary.extend({
  projectId: z.uuid(), name: z.string(), repository: z.string(), framework: z.string(),
  productionUrl: z.string().nullable(), previewUrl: z.string().nullable(),
  failureReason: z.string().nullable(), finishedAt: z.string().nullable(), buildLog: z.string().optional(),
});
const terminal = new Set(['failed', 'ready', 'canceled']);

export function deploymentPath(project: string, id: string) {
  if (!z.uuid().safeParse(id).success) throw new CliError('INVALID_ID', 'Use a deployment ID from marcel deployments.');
  return '/projects/' + project + '/deployments/' + id;
}

async function follow(path: string, id: string, timeout: number) {
  const deadline = Date.now() + timeout * 1000;
  let sequence = 0;
  let previous = '';
  let retries = 0;
  while (Date.now() < deadline) {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(Math.max(1, deadline - Date.now()))]);
    try {
      const response = await request(path + '/events', {
        headers: { 'Last-Event-ID': String(sequence), Accept: 'text/event-stream' }, signal,
      });
      if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        throw new CliError('STREAM_ERROR', 'Expected a deployment event stream.');
      }
      const stream = response.body.pipeThrough(new TextDecoderStream()).pipeThrough(new EventSourceParserStream());
      for await (const message of stream) {
        const item = event.parse(JSON.parse(message.data));
        if (item.sequence <= sequence) continue;
        retries = 0;
        sequence = item.sequence;
        if (jsonl) output({ type: 'event', id, ...item }, '');
        if (previous !== item.status) progress('  ' + item.status);
        if (item.message) progress(item.message);
        previous = item.status;
        if (terminal.has(item.status)) return;
      }
    } catch (error) {
      if (error instanceof CliError && error.code !== 'CONNECTION_FAILED') throw error;
      if (error instanceof z.ZodError || error instanceof SyntaxError) throw new CliError('STREAM_ERROR', 'Invalid deployment event.');
    } finally {
      controller.abort();
    }
    if (Date.now() >= deadline) break;
    const current = await api(path, detail, { signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) })
      .catch(() => null);
    if (current && terminal.has(current.status)) return;
    if (++retries > 5) throw new CliError('STREAM_LOST', 'Reconnect with marcel inspect ' + id + ' --wait');
    progress('Reconnecting to deployment logs…');
    await sleep(Math.min(1000 * retries, Math.max(0, deadline - Date.now())));
  }
  throw new CliError('WAIT_TIMEOUT', 'Wait timed out. Check the build with marcel inspect ' + id + ' --wait');
}

export type InspectOptions = { wait: boolean; timeout: number; logs?: boolean; requireLive?: boolean };

export async function inspect(project: string, id: string, options: InspectOptions) {
  const path = deploymentPath(project, id);
  if (options.wait) {
    progress('Deployment ' + id);
    await follow(path, id, options.timeout);
  }
  const item = await api(path + (options.logs ? '?logs=1' : ''), detail);
  const lines = [
    item.name + '  ' + item.environment + '  ' + item.status, item.id,
    item.branch + '  ' + item.commitSha, item.previewUrl && 'Preview     ' + item.previewUrl,
    item.productionUrl && 'Production  ' + item.productionUrl,
    item.failureReason, !options.wait && item.buildLog,
  ];
  const failed = options.wait && item.status !== 'ready';
  const superseded = options.wait && options.requireLive && !item.productionUrl;
  if (!machine || (!failed && !superseded)) {
    output(jsonl ? { type: 'deployment', ...item } : item, lines.filter(Boolean).join('\n'));
  }
  if (failed) fail(new CliError('DEPLOYMENT_' + item.status.toUpperCase(), 'Deployment ' + item.id + ' ' + item.status + '.'), item);
  else if (superseded) fail(new CliError('RELEASE_SUPERSEDED', 'Another release took precedence. Check marcel production.'), item);
  return item;
}

import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { EventSourceParserStream } from 'eventsource-parser/stream';
import { CliError, jsonl, output, progress } from '../output/index.js';
import { formatRecord } from '../output/runtime.js';
import { api, request } from './client.js';
import { records, type Row } from './runtime.js';

class LogTail {
  private readonly seen = new Map<string, string>();
  private first = true;
  private oldest: string | null = null;
  private head: string | undefined;

  constructor(private readonly path: string, private readonly filters: URLSearchParams) {}

  private emit(row: Row) {
    const previous = this.seen.get(row.requestId);
    const fingerprint = createHash('sha256').update(JSON.stringify(row)).digest('hex');
    if (previous === fingerprint) return;
    this.seen.set(row.requestId, fingerprint);
    if (this.seen.size > 5000) this.seen.delete(this.seen.keys().next().value!);
    output({ type: previous ? 'update' : 'log', ...row }, (previous ? 'Updated  ' : '') + formatRecord(row, false));
  }

  async refresh(signal: AbortSignal) {
    const params = new URLSearchParams(this.filters);
    if (!this.first) params.set('limit', '100');
    const batch: Row[] = [];
    while (true) {
      const { rows, next } = await api(this.path + '?' + params, records, { signal });
      if (this.first) this.oldest = next;
      for (const row of rows) {
        const key = Date.parse(row.startedAt) + ':' + row.requestId;
        if (this.oldest && key < this.oldest && !this.seen.has(row.requestId)) break;
        batch.push(row);
      }
      if (this.first || !next || !this.head || next <= this.head) break;
      params.set('cursor', next);
    }
    if (batch.length) {
      const newest = batch[0]!;
      this.head = Date.parse(newest.startedAt) + ':' + newest.requestId;
      for (const row of batch.reverse()) this.emit(row);
    }
    if (this.first) {
      if (jsonl) output({ type: 'ready' }, '');
      else progress('Following runtime requests. Press Ctrl+C to stop.');
      this.first = false;
    }
  }
}

export async function followLogs(path: string, params: URLSearchParams, timeout: number | undefined) {
  const tail = new LogTail(path + '/logs', params);
  const stopped = new AbortController();
  const stop = () => stopped.abort();
  const timer = timeout && setTimeout(stop, timeout * 1000);
  process.once('SIGINT', stop);
  let failures = 0;
  try {
    while (!stopped.signal.aborted) {
      const connection = new AbortController();
      const signal = AbortSignal.any([connection.signal, stopped.signal, AbortSignal.timeout(260000)]);
      try {
        const response = await request(path + '/events', { headers: { Accept: 'text/event-stream' }, signal });
        if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
          throw new CliError('STREAM_ERROR', 'Expected a runtime event stream.');
        }
        const stream = response.body.pipeThrough(new TextDecoderStream(), { signal })
          .pipeThrough(new EventSourceParserStream(), { signal });
        for await (const event of stream) {
          if (event.data !== 'refresh') continue;
          await tail.refresh(AbortSignal.any([signal, AbortSignal.timeout(30000)]));
          failures = 0;
        }
      } catch (error) {
        if (stopped.signal.aborted) break;
        if (error instanceof CliError && !['CONNECTION_FAILED', 'HTTP_502', 'HTTP_503', 'HTTP_504'].includes(error.code)) throw error;
      } finally {
        connection.abort();
      }
      if (++failures > 5) throw new CliError('STREAM_LOST', 'Runtime stream interrupted. Run marcel logs --follow again.');
      progress('Reconnecting to runtime logs…');
      await delay(1000 * failures, undefined, { signal: stopped.signal }).catch(() => {});
    }
  } finally {
    if (timer) clearTimeout(timer);
    process.off('SIGINT', stop);
  }
}

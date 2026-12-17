import type { Detail, Row } from '../api/runtime.js';
import { clean, jsonl, output, progress } from './index.js';

export function number(value: number | null) {
  return value === null ? '—' : String(Number(value.toFixed(2)));
}

const ms = (value: number | null) => value === null ? '—' : number(value) + ' ms';
const line = (value: string) => clean(value).replaceAll('\n', ' ');

function request(row: Pick<Row, 'startedAt' | 'method' | 'path' | 'status' | 'duration' | 'failure' | 'requestId'>) {
  return [row.startedAt, row.method ?? '—', line(row.path ?? '—'), row.status ?? '—', row.failure, ms(row.duration), row.requestId]
    .filter(Boolean).join('  ');
}

function messages(row: Row | Detail) {
  return row.logs.map(entry => '  +' + ms(entry.offset) + '  ' + entry.level + '  ' +
    entry.message.replaceAll('\n', '\n    ') + (entry.span ? '  [' + entry.span + ']' : ''));
}

export function formatRecord(row: Row, traces: boolean) {
  const meta = [row.environment, row.deploymentId, traces && row.traceId, traces && row.spanCount + ' spans',
    row.truncated && 'truncated'].filter(Boolean);
  return [request(row), '  ' + meta.join('  '), ...messages(row)].join('\n');
}

export function printRecords(data: { rows: Row[]; next: string | null }, traces: boolean) {
  if (jsonl) {
    for (const row of data.rows) output({ type: traces ? 'trace' : 'log', ...row }, '');
    output({ type: 'page', next: data.next }, '');
    return;
  }
  output(data, data.rows.map(row => formatRecord(row, traces)).join('\n') ||
    (traces ? 'No matching traces.' : 'No matching runtime requests.'));
  if (data.next) progress('More results available. Continue with --cursor ' + data.next);
}

function waterfall(row: Pick<Detail, 'root' | 'spans'>) {
  const children = new Map<string | undefined, Detail['spans']>();
  for (const span of [...row.spans].sort((a, b) => a.start - b.start)) {
    const siblings = children.get(span.parent) ?? [];
    siblings.push(span);
    children.set(span.parent, siblings);
  }
  const seen = new Set<string>();
  const lines: string[] = [];
  function visit(span: Detail['spans'][number], depth: number) {
    if (seen.has(span.id)) return;
    seen.add(span.id);
    lines.push('  '.repeat(depth) + '+' + ms(span.start) + '  ' + ms(span.duration) + '  ' +
      span.kind + '  ' + line(span.name) + '  ' + span.id + (span.error ? '  ERROR' : ''));
    for (const child of children.get(span.id) ?? []) visit(child, depth + 1);
  }
  for (const top of children.get(row.root ?? undefined) ?? []) visit(top, 1);
  for (const span of row.spans) visit(span, 1);
  return lines;
}

export function formatTrace(row: Detail) {
  return [
    request(row), 'Deployment  ' + row.deploymentId + '  ' + row.environment + '  ' + row.commit.slice(0, 12),
    'Trace  ' + (row.traceId ?? 'unavailable') + '  Root  ' + (row.root ?? '—'),
    'Invocation  ' + ms(row.invocation) + '  Initialization  ' + ms(row.init) +
      '  Memory  ' + number(row.memory) + ' / ' + number(row.capacity) + ' MB',
    row.truncated && 'Some spans or messages were truncated during collection.',
    row.spans.length ? 'Spans  (offset, duration, kind, name, ID)' : 'No recorded spans.',
    ...waterfall(row), row.logs.length && 'Application logs', ...messages(row),
    ...row.linked.flatMap(link => ['Linked request  ' + request(link), ...waterfall(link)]),
  ].filter(Boolean).join('\n');
}

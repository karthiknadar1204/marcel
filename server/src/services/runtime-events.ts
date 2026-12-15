import { z } from 'zod';
import { runtimeRecord } from '../validators/runtime';
import type { requests } from '../models';

export type RuntimeEvent = { message: string; timestamp: number };
type Invocation = Omit<typeof requests.$inferInsert, 'projectId' | 'deploymentId'>;

export function runtimeSource(stream: string) {
  const match = /^\d{4}\/\d\d\/\d\d\/marcel-site-([a-f0-9-]{36})\[(\d+)\]\[?[a-f0-9]{32}\]?$/.exec(stream);
  if (!match || !z.uuid().safeParse(match[1]).success) return;
  return { projectId: match[1], version: match[2] };
}

function parseReport(line: string, timestamp: number): Invocation | undefined {
  const match = /^REPORT RequestId: ([a-f0-9-]{36})\s+Duration: ([\d.]+) ms.*?Memory Size: (\d+) MB\s+Max Memory Used: (\d+) MB/.exec(line);
  if (!match || !z.guid().safeParse(match[1]).success) return;
  const invocation = Number(match[2]);
  if (!Number.isFinite(invocation) || invocation > 900000) return;
  const init = /Init Duration: ([\d.]+) ms/.exec(line);
  return {
    requestId: match[1], startedAt: new Date(timestamp - invocation), invocation,
    memory: Number(match[4]), capacity: Number(match[3]), init: init ? Number(init[1]) : null,
    failure: /Status: (timeout|error)/.exec(line)?.[1],
  };
}

function parseEvent({ message, timestamp }: RuntimeEvent, deploymentId: string): Invocation | undefined {
  if (message.startsWith('REPORT ')) return parseReport(message, timestamp);
  const line = /^\S+\t([a-f0-9-]{36})\tINFO\t(.+)$/s.exec(message.trimEnd());
  if (!line || !z.guid().safeParse(line[1]).success) return;
  const [, requestId, body] = line;
  const legacy = /^([A-Z]+) ([1-5]\d\d) ([a-f0-9-]{36})$/.exec(body);
  if (legacy?.[3] === deploymentId) {
    return { requestId, startedAt: new Date(timestamp), method: legacy[1], status: Number(legacy[2]) };
  }
  const match = /^MARCEL_(START|REQUEST) (.+)$/s.exec(body);
  if (!match) return;
  let data: unknown;
  try { data = JSON.parse(match[2]); } catch { return; }
  const parsed = runtimeRecord.safeParse(data);
  if (!parsed.success || parsed.data.requestId !== requestId) return;
  const { startedAt, ...record } = parsed.data;
  if (Math.abs(startedAt - timestamp) > 60000) return;
  return { ...record, startedAt: new Date(startedAt) };
}

export function collectInvocations(events: RuntimeEvent[], deploymentId: string) {
  const byId = new Map<string, Invocation>();
  for (const event of events) {
    const next = parseEvent(event, deploymentId);
    if (!next) continue;
    const old = byId.get(next.requestId);
    if (old?.duration != null && next.traceId && next.duration == null) continue;
    const startedAt = old?.traceId && !next.traceId ? old.startedAt : next.startedAt;
    byId.set(next.requestId, { ...old, ...next, startedAt });
  }
  return [...byId.values()];
}

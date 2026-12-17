import { z } from 'zod';
import { CliError } from '../output/index.js';

const span = z.object({
  id: z.string(), parent: z.string().optional(), name: z.string(), kind: z.string(),
  start: z.number(), duration: z.number(), error: z.boolean(),
});
const log = z.object({
  offset: z.number(), level: z.string(), message: z.string(), span: z.string().optional(),
});
const invocation = z.object({
  requestId: z.guid(), startedAt: z.string(), method: z.string().nullable(), path: z.string().nullable(),
  status: z.number().nullable(), duration: z.number().nullable(), failure: z.string().nullable(), root: z.string().nullable(),
});
const record = invocation.extend({
  deploymentId: z.uuid(), environment: z.enum(['preview', 'production']), host: z.string().nullable(),
  commit: z.string(), branch: z.string(), traceId: z.string().nullable(), truncated: z.boolean(), logs: z.array(log),
});
const spans = { parent: z.string().nullable(), spans: z.array(span) };
export const detail = record.extend({
  ...spans, projectId: z.uuid(), init: z.number().nullable(), invocation: z.number().nullable(),
  memory: z.number().nullable(), capacity: z.number().nullable(), linked: z.array(invocation.extend(spans)),
});
export const records = z.object({
  rows: z.array(record.extend({ spanCount: z.number() })), next: z.string().nullable(),
});

export type Row = z.infer<typeof records>['rows'][number];
export type Detail = z.infer<typeof detail>;

export type Filters = {
  env?: string; deployment?: string; path?: string; method?: string; status?: string;
  search?: string; trace?: string; minDuration?: string; level?: string;
};

export function minutes(value: string) {
  const match = /^([1-9]\d*)(m|h|d)$/.exec(value);
  const range = match && Number(match[1]) * (match[2] === 'd' ? 1440 : match[2] === 'h' ? 60 : 1);
  if (!range || range > 10080) throw new CliError('INVALID_RANGE', 'Use a whole duration from 1m to 7d, such as 30m, 1h or 24h.');
  return range;
}

export function runtimeParams(input: Filters, range: number) {
  const parsed = z.object({
    environment: z.enum(['preview', 'production']).optional(), deployment: z.uuid().optional(),
    path: z.string().min(1).max(1024).optional(), method: z.string().regex(/^[A-Z-]{1,32}$/).optional(),
    status: z.string().regex(/^([1-5](\d\d|xx)|failed|timeout)$/).optional(),
    q: z.string().min(1).max(160).optional(), trace: z.string().regex(/^[a-f0-9]{32}$/).optional(),
    minimum: z.string().regex(/^\d+$/).refine(value => Number(value) <= 900000).optional(),
    level: z.enum(['info', 'log', 'warn', 'debug', 'error']).optional(),
  }).safeParse({
    environment: input.env, deployment: input.deployment, path: input.path, method: input.method?.toUpperCase(),
    status: input.status?.toLowerCase(), q: input.search, trace: input.trace?.toLowerCase(),
    minimum: input.minDuration, level: input.level,
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0]);
    const label = { environment: 'env', q: 'search', minimum: 'min-duration' }[field] ?? field;
    throw new CliError('INVALID_FILTER', 'Invalid --' + label + '. Check --help for accepted values.');
  }
  const params = new URLSearchParams({ range: String(range) });
  for (const [key, value] of Object.entries(parsed.data)) if (value !== undefined) params.set(key, value);
  return params;
}

import { z } from 'zod';

const spanId = z.string().regex(/^[a-f0-9]{16}$/);
const traceId = z.string().regex(/^[a-f0-9]{32}$/);
const timing = z.number().nonnegative().max(3600000);
const level = z.enum(['log', 'info', 'warn', 'error', 'debug']);
const label = (length: number) => z.string().max(length).refine(value => !/[\0\uD800-\uDFFF]/u.test(value));

const span = z.object({
  id: spanId, parent: spanId.optional(), name: label(160),
  kind: z.enum(['runtime', 'http', 'server', 'database', 'app']),
  start: timing, duration: timing, error: z.boolean(),
});

const message = z.object({
  offset: timing, level, message: label(2048), span: spanId.optional(),
});

export const runtimeRecord = z.object({
  requestId: z.guid(), method: z.string().regex(/^[A-Z-]{1,32}$/), path: label(1024), host: label(255),
  startedAt: z.number().int().positive(), status: z.number().int().min(100).max(599).optional(),
  traceId, root: spanId, parent: spanId.optional(), duration: timing.optional(),
  spans: z.array(span).max(100), logs: z.array(message).max(32), truncated: z.boolean().default(false),
});

export type RuntimeSpan = z.infer<typeof span>;
export type RuntimeLog = z.infer<typeof message>;

export const runtimeQuery = z.object({
  range: z.enum(['30', '60', '360', '720', '1440', '10080']).default('30'),
  environment: z.enum(['preview', 'production']).optional(),
  deployment: z.uuid().optional(),
  q: label(160).optional(),
  path: label(1024).optional(),
  method: z.string().regex(/^[A-Z-]{1,32}$/).optional(),
  status: z.union([z.enum(['1xx', '2xx', '3xx', '4xx', '5xx', 'failed', 'timeout']), z.string().regex(/^[1-5]\d\d$/)]).optional(),
  level: level.optional(),
  minimum: z.coerce.number().int().min(0).max(900000).optional(),
  traced: z.literal('1').optional(),
  cursor: z.string().regex(/^\d{13}:[a-f0-9-]{36}$/).refine(v => z.guid().safeParse(v.slice(14)).success).optional(),
});

export const cdnQuery = runtimeQuery.pick({ range: true }).strict();

const filters = runtimeQuery.omit({ traced: true, cursor: true }).extend({
  range: z.coerce.number().int().min(1).max(10080),
  trace: traceId.optional(),
}).strict();

export const recordsQuery = filters.extend({
  cursor: runtimeQuery.shape.cursor,
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const metricsQuery = filters.extend({ routes: z.literal('1').optional(), compare: z.uuid().optional() });
export type RecordsQuery = z.infer<typeof recordsQuery>;
export type MetricsQuery = z.infer<typeof metricsQuery>;
export type RuntimeQuery = z.infer<typeof runtimeQuery>;

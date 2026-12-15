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
  spans: z.array(span).max(100), logs: z.array(message).max(32), truncated: z.boolean(),
});

export type RuntimeSpan = z.infer<typeof span>;
export type RuntimeLog = z.infer<typeof message>;

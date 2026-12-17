import { z } from 'zod';

const measures = z.object({
  total: z.number(), failed: z.number(), timeout: z.number(), clientErrors: z.number(),
  invocations: z.number(), cold: z.number(), compute: z.number(), timed: z.number(),
  p50: z.number().nullable(), p95: z.number().nullable(), memory: z.number().nullable(), capacity: z.number().nullable(),
});
const window = z.object({
  start: z.number(), interval: z.number(), totals: measures,
  series: z.array(measures.extend({ bucket: z.number() })),
  routes: z.array(measures.extend({ path: z.string().nullable(), method: z.string().nullable() })).optional(),
});
export const stats = window.extend({ comparison: window.optional() });
export const cdn = z.discriminatedUnion('state', [
  z.object({ state: z.literal('unconfigured') }),
  z.object({
    state: z.literal('ready'), start: z.number(), end: z.number(), total: z.number(), reported: z.boolean(),
    series: z.array(z.object({ timestamp: z.number(), total: z.number() })),
  }),
]);

export type Window = z.infer<typeof window>;
export type Measures = z.infer<typeof measures>;

export const names = ['requests', 'invocations', 'cold-starts', 'error-rate', 'errors', 'timeouts',
  'client-errors', 'latency', 'coverage', 'compute', 'memory', 'cdn-requests'] as const;
export type Metric = typeof names[number];

export function values(row: Measures | undefined, metric: Metric | undefined) {
  const total = row?.total ?? 0;
  const failed = row?.failed ?? 0;
  const timed = row?.timed ?? 0;
  const all = {
    requests: total, invocations: row?.invocations ?? 0, 'cold-starts': row?.cold ?? 0,
    'error-rate': total ? 100 * failed / total : null, errors: failed,
    timeouts: row?.timeout ?? 0, 'client-errors': row?.clientErrors ?? 0,
    latency: { p50Ms: row?.p50 ?? null, p95Ms: row?.p95 ?? null, timed },
    coverage: total ? 100 * timed / total : null, compute: row?.invocations ? row.compute : null,
    memory: { peakMB: row?.memory ?? null, allocatedMB: row?.capacity ?? null },
  };
  return Object.fromEntries(Object.entries(all).filter(([key]) => !metric || key === metric));
}

export function summarize(data: Window, metric: Metric | undefined, series: boolean) {
  const buckets = new Map(data.series.map(point => [point.bucket, point]));
  return {
    metrics: values(data.totals, metric),
    routes: data.routes?.map(route => ({ method: route.method, path: route.path, metrics: values(route, metric) })),
    series: series ? Array.from({ length: 60 }, (_, bucket) => ({
      timestamp: new Date(data.start + bucket * data.interval / 60).toISOString(),
      metrics: values(buckets.get(bucket), metric),
    })) : undefined,
  };
}

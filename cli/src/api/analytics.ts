import { z } from 'zod';
import { CliError } from '../output/index.js';

export const reports = ['overview', 'pages', 'sources', 'countries', 'devices', 'goals', 'funnels', 'bots', 'revenue', 'realtime'] as const;
export type Report = typeof reports[number];
export const environment = z.enum(['production', 'preview']);
export const site = z.object({
  id: z.string().regex(/^[\w-]{8,64}$/), domain: z.hostname(), environment, timezone: z.string(),
  currency: z.string().regex(/^[A-Z]{3}$/), installedAt: z.number().nullable(),
});
export const verification = z.object({ site: site.nullable(), lastPageview: z.number().nullable() });
const meta = z.object({ domain: z.string(), environment, timezone: z.string(), currency: z.string(), decimals: z.int().min(0).max(6) });
const range = z.object({ from: z.number(), to: z.number(), granularity: z.string() });
const dated = meta.extend({ range, previousRange: range.nullable() });
const traffic = z.object({
  visitors: z.number(), sessions: z.number(), pageviews: z.number(), avgDuration: z.number(), bounceRate: z.number(),
});
const totals = traffic.extend({
  revenue: z.number(), payments: z.number(), customers: z.number(), revenuePerVisitor: z.number(), conversionRate: z.number(),
});
const rows = z.array(z.object({
  label: z.string().nullable(), visitors: z.number(), pageviews: z.number().optional(),
  completions: z.number().optional(), revenue: z.number().optional(), customers: z.number().optional(),
}));
const bots = z.array(z.object({ bot: z.string(), category: z.string(), requests: z.number() }));
const funnels = z.array(z.object({
  id: z.string().nullable(), name: z.string(), steps: z.array(z.object({
    type: z.enum(['page', 'goal']), value: z.string(), visitors: z.number(),
    conversion: z.number().nullable(), dropOff: z.number().nullable(),
  })),
}));
export const result = z.discriminatedUnion('report', [
  dated.extend({ report: z.literal('overview'), current: z.union([totals, traffic]), previous: z.union([totals, traffic]).nullable(), online: z.number() }),
  dated.extend({ report: z.literal('revenue'), current: totals, previous: totals.nullable() }),
  dated.extend({ report: z.enum(['pages', 'sources', 'countries', 'devices', 'goals']), current: rows, previous: rows.nullable() }),
  dated.extend({ report: z.literal('bots'), current: bots, previous: bots.nullable() }),
  dated.extend({ report: z.literal('funnels'), current: funnels, previous: funnels.nullable() }),
  meta.extend({ report: z.literal('realtime'), online: z.number(), pages: z.array(z.object({page: z.string().nullable(), visitors: z.number()})) }),
]);
export type Analytics = z.infer<typeof result>;

export type Options = {
  project?: string; env: string; period?: string; from?: string; to?: string;
  compare?: string; limit?: string; filter?: string[]; step?: string[];
};
const periods = ['today', 'yesterday', '24h', '48h', '7d', '30d', '90d', '12m', 'all'];
const visitorFilters = ['channel','source','referrer_domain','utm_source','utm_medium','utm_campaign','utm_term',
  'utm_content','ref','country','region','city','browser','os','device','entry_page','exit_page','hostname','page','goal'];

export function target(env: string) {
  if (!environment.safeParse(env).success) throw new CliError('INVALID_ENV', 'Use --env production or preview.');
  return new URLSearchParams({ env });
}

export function reportParams(name: Report, options: Options) {
  const params = target(options.env);
  const { period, from, to, compare, limit, filter, step } = options;
  if (from || to) {
    if (period || !from || !to || !z.iso.date().safeParse(from).success || !z.iso.date().safeParse(to).success || from > to) {
      throw new CliError('INVALID_RANGE', 'Use --from YYYY-MM-DD and --to YYYY-MM-DD in order, without --period.');
    }
    params.set('from', from);
    params.set('to', to);
  }
  if (period !== undefined && !periods.includes(period)) throw new CliError('INVALID_RANGE', 'Choose ' + periods.join(', ') + '.');
  if (period) params.set('period', period);
  if (compare !== undefined && compare !== 'previous') throw new CliError('USAGE', 'Use --compare previous.');
  if (compare) params.set('compare', compare);
  if (limit !== undefined) {
    const max = name === 'funnels' ? 20 : 100;
    if (!/^[1-9]\d*$/.test(limit) || Number(limit) > max) throw new CliError('INVALID_LIMIT', 'Choose 1 to ' + max + ' results.');
    params.set('limit', limit);
  }
  if (filter) {
    const allowed = name === 'bots' ? ['page', 'bot', 'group'] : visitorFilters;
    const fields = new Map<string, string>();
    for (const entry of filter) {
      const i = entry.indexOf('=');
      const key = entry.slice(0, i);
      const value = entry.slice(i + 1);
      if (i < 1 || !allowed.includes(key) || fields.has(key) || !value || value.length > 500) {
        throw new CliError('INVALID_FILTER', 'Use each --filter name=value once. Choose ' + allowed.join(', ') + '.');
      }
      fields.set(key, value);
    }
    params.set('filters', JSON.stringify(Object.fromEntries(fields)));
  }
  if (step) {
    if (step.length < 2 || step.length > 10 || limit) throw new CliError('USAGE', 'Pass 2 to 10 ordered --step values without --limit.');
    const steps = step.map(value => {
      const match = /^(page|goal):(.{1,200})$/.exec(value);
      if (!match?.[2]?.trim()) throw new CliError('USAGE', 'Use --step page:/path or --step goal:signup.');
      return { type: match[1], value: match[2].trim() };
    });
    params.set('steps', JSON.stringify(steps));
  }
  return params;
}

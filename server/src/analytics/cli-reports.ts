import { z } from 'zod';
import { ServiceError } from '../errors/service-error';
import { botWhere } from './bots';
import { analyticsDb } from './database';
import type { Site } from './env';
import { PERIODS, resolveRange, tzOffset } from './lib/time';
import { currencyDecimals } from './lib/currency';
import { activeSessions, breakdown, funnel, SESSION_FILTERS, totals, type Ctx, type FunnelStep } from './stats';

const dimensions = { pages: 'page', sources: 'source', countries: 'country', devices: 'device', goals: 'goal' } as const;
export const report = z.enum(['overview', 'realtime', 'pages', 'sources', 'countries', 'devices', 'goals', 'funnels', 'bots', 'revenue']);
const filters = z.partialRecord(z.enum([...SESSION_FILTERS, 'goal', 'page']), z.string().max(500));
const botFilters = z.strictObject({
  bot: z.string().min(1).max(500).optional(), page: z.string().min(1).max(500).optional(),
  group: z.enum(['answers', 'indexing', 'training', 'other']).optional(),
});
const steps = z.array(z.strictObject({
  type: z.enum(['page', 'goal']), value: z.string().trim().min(1).max(200),
})).min(2).max(10);
export const query = z.strictObject({
  env: z.enum(['production', 'preview']).default('production'),
  period: z.enum(PERIODS).exclude(['custom']).optional(),
  from: z.iso.date().optional(), to: z.iso.date().optional(),
  compare: z.literal('previous').optional(), limit: z.coerce.number().int().min(1).max(100).default(10),
  filters: z.string().max(5000).optional(), steps: z.string().max(4096).optional(),
}).refine(q => !q.from && !q.to || !!q.from && !!q.to && !q.period && q.from <= q.to);

function decode<T>(schema: z.ZodType<T>, input: string, name: string) {
  const result = schema.safeParse(parse(input));
  if (!result.success) throw new ServiceError(422, 'Invalid analytics ' + name + '.');
  return result.data;
}

function parse(text: string) {
  try { return JSON.parse(text); } catch { return null; }
}

async function readFunnels(site: Site, input: string | undefined, limit: number) {
  if (input) return [{ id: null, name: 'Custom funnel', steps: decode(steps, input, 'steps') }];
  const { results } = await analyticsDb.prepare(
    'SELECT id, name, steps FROM analytics_funnels WHERE site_id = ? ORDER BY created_at, id LIMIT ?',
  ).bind(site.id, limit).all<{ id: string; name: string; steps: string }>();
  return results.map(row => ({ ...row, steps: decode(steps, row.steps, 'steps') }));
}

async function conversion(ctx: Ctx, definition: {id: string | null; name: string; steps: FunnelStep[]}) {
  const counts = await funnel(ctx, definition.steps);
  return { id: definition.id, name: definition.name, steps: counts.map((step, i) => {
    const previous = counts[i - 1]?.visitors;
    return { ...step, dropOff: previous ? (previous - step.visitors) / previous : null,
      conversion: counts[0].visitors ? step.visitors / counts[0].visitors : null };
  }) };
}

async function crawlers(ctx: Ctx, f: z.infer<typeof botFilters>, limit: number) {
  const { where, params } = botWhere(ctx.site, ctx.range, {
    bots: f.bot ? [f.bot] : undefined, pages: f.page ? [f.page] : undefined, group: f.group,
  });
  const { results } = await ctx.db.prepare(`SELECT bot, category, SUM(requests) AS requests FROM analytics_bot_hits
    WHERE ${where} GROUP BY bot, category ORDER BY requests DESC, bot LIMIT ?`).bind(...params, limit).all();
  return results;
}

export async function analyticsReport(site: Site, name: z.infer<typeof report>, q: z.infer<typeof query>, includeRevenue: boolean) {
  if (name === 'funnels' && q.limit > 20) throw new ServiceError(422, 'Choose up to 20 funnels.');
  if (name !== 'funnels' && q.steps) throw new ServiceError(422, 'Steps require a funnel report.');
  if (name === 'realtime' && (q.period || q.from || q.compare)) throw new ServiceError(422, 'Realtime uses the last five minutes.');
  const range = resolveRange({ ...q, period: q.from ? 'custom' : q.period ?? '7d' }, site.timezone, site.created_at);
  if (range.from > Date.now()) throw new ServiceError(422, 'The start date is in the future.');
  const context: Ctx = { db: analyticsDb, site, range, offset: tzOffset(site.timezone, range.to),
    filters: name === 'bots' ? {} : decode(filters, q.filters ?? '{}', 'filters') };
  const meta = { report: name, domain: site.domain, environment: site.environment, timezone: site.timezone,
    currency: site.currency, decimals: currencyDecimals(site.currency) };
  if (name === 'realtime') return { ...meta, ...await activeSessions(context, q.limit) };
  const definitions = name === 'funnels' ? await readFunnels(site, q.steps, q.limit) : [];
  async function read(ctx: Ctx, kind: Exclude<typeof name, 'realtime'>) {
    if (kind === 'bots') return crawlers(ctx, decode(botFilters, q.filters ?? '{}', 'crawler filters'), q.limit);
    if (kind === 'funnels') {
      const rows = [];
      for (const definition of definitions) rows.push(await conversion(ctx, definition));
      return rows;
    }
    if (kind === 'overview' || kind === 'revenue') {
      const stats = await totals(ctx);
      if (includeRevenue) return stats;
      const { visitors, sessions, pageviews, bounceRate, avgDuration } = stats;
      return { visitors, sessions, pageviews, bounceRate, avgDuration };
    }
    const rows = await breakdown(ctx, dimensions[kind], q.limit);
    return rows.slice(0, q.limit).map(({ label, visitors, pageviews, revenue, customers }) => ({
      label, visitors, ...(kind === 'goals' ? { completions: pageviews ?? 0 } : { pageviews }),
      ...(includeRevenue && { revenue, customers }),
    }));
  }
  const previousRange = q.compare ? { ...range, from: range.from - (range.to - range.from), to: range.from } : null;
  const [current, previous, live] = await Promise.all([
    read(context, name), previousRange && read({ ...context, range: previousRange }, name),
    name === 'overview' ? activeSessions(context, 1) : undefined,
  ]);
  return { ...meta, range, current, previousRange, previous, online: live?.online };
}

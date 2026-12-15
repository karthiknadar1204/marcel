import { createHmac } from 'node:crypto';
import { analyticsDb } from './database';
import { Hono, type Context } from 'hono';
import type { AppEnv, Site } from './env';
import { botStats } from './bots';
import { convertForeignPayments } from './fx';
import { randomId } from './lib/crypto';
import { breakdown, funnel, makeCtx, overview, realtime } from './stats';

export const shareRoutes = new Hono<AppEnv>();

const TOKEN = /^[a-z0-9]{16,64}$/;

export const newShareToken = () => randomId(16);

shareRoutes.use('/:token/*', async (c, next) => {
  const token = c.req.param('token');
  const site = TOKEN.test(token)
    ? await analyticsDb.prepare('SELECT * FROM analytics_sites WHERE share_token = ?').bind(token).first<Site>()
    : null;
  if (!site) return c.json({ error: 'This link is not shared, or sharing was turned off.' }, 404);
  c.set('site', site);
  await next();
});

export const sharedSite = (s: Site) => ({
  id: s.id,
  name: s.name,
  domain: s.domain,
  timezone: s.timezone,
  currency: s.currency,
  created_at: s.created_at,
});

export function anonymizeOverview<T extends { series: { customers: { name: string | null; visitor: string | null }[] }[] }>(o: T): T {
  return { ...o, series: o.series.map((p) => ({ ...p, customers: p.customers.map((x,i) => ({ ...x, id: String(i), name: null, visitor: null })) })) };
}

function anonymizeRealtime(r: Awaited<ReturnType<typeof realtime>>, site: Site) {
  const anonymous = (id: string | null) => id
    ? createHmac('sha256',site.api_key).update(site.share_token + ':' + id).digest('hex').slice(0,20)
    : null;
  return {
    ...r,
    visitors: r.visitors.map(v => ({ ...v, visitor_id: anonymous(v.visitor_id), session_id: null, name: null, email: null })),
    feed: r.feed.map(f => ({ ...f, id: anonymous(f.id), visitor_id: anonymous(f.visitor_id), name: null })),
  };
}

const site = (c: Context<AppEnv>) => c.get('site');

shareRoutes.get('/:token/site', (c) => c.json(sharedSite(site(c))));

shareRoutes.get('/:token/overview', async (c) => {
  await convertForeignPayments(analyticsDb, site(c)).catch(() => 0);
  return c.json(anonymizeOverview(await overview(makeCtx(c), { compare: c.req.query('compare') === '1' })));
});

shareRoutes.get('/:token/breakdown', async (c) => {
  try {
    return c.json(await breakdown(makeCtx(c), c.req.query('dim') ?? 'source', Number(c.req.query('limit')) || 100));
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
});

shareRoutes.get('/:token/realtime', async (c) => c.json(anonymizeRealtime(await realtime(analyticsDb, site(c)), site(c))));

shareRoutes.get('/:token/bots', botStats);

shareRoutes.get('/:token/funnels', async (c) => {
  const res = await analyticsDb.prepare('SELECT id, name, steps FROM analytics_funnels WHERE site_id = ? ORDER BY created_at').bind(site(c).id).all();
  return c.json(res.results.map((f: any) => ({ ...f, steps: JSON.parse(f.steps) })));
});

shareRoutes.get('/:token/funnels/:fid/stats', async (c) => {
  const f = await analyticsDb.prepare('SELECT steps FROM analytics_funnels WHERE id = ? AND site_id = ?')
    .bind(c.req.param('fid'), site(c).id)
    .first<{ steps: string }>();
  if (!f) return c.json({ error: 'funnel not found' }, 404);
  return c.json(await funnel(makeCtx(c), JSON.parse(f.steps)));
});

shareRoutes.all('*', (c) => c.json({ error: 'not found' }, 404));

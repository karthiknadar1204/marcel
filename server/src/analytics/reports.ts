import { analyticsDb } from './database';
import { Hono } from 'hono';
import { type AppEnv } from './env';
import { randomId } from './lib/crypto';
import { convertForeignPayments } from './fx';
import { handlePolarImport } from './polar';
import { learnDodoProducts, rematchPayments } from './payments';
import { botStats } from './bots';
import { breakdown, customers, funnel, makeCtx, overview, realtime, visitorProfile, visitors, type FunnelStep } from './stats';
import { handleClearDatafastImport, handleImportBatch } from './importer';
import { NOTE_ICONS } from './lib/noteIcons';
import { parseDay } from './lib/time';
export const reports = new Hono<AppEnv>();
reports.get('/bots', botStats);
reports.post('/import/datafast', handleImportBatch);
reports.post('/import/polar', handlePolarImport);
reports.delete('/import/datafast', handleClearDatafastImport);

reports.get('/overview', async (c) => {
  await convertForeignPayments(analyticsDb, c.get('site')).catch(() => 0);
  return c.json(await overview(makeCtx(c), { compare: c.req.query('compare') === '1' }));
});

reports.get('/breakdown', async (c) => {
  try {
    return c.json(await breakdown(makeCtx(c), c.req.query('dim') ?? 'source', Number(c.req.query('limit')) || 100));
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
});

reports.get('/pending-payments', async (c) => {
  const r = await analyticsDb.prepare(
    `SELECT product_id, COUNT(*) AS count, SUM((payload::jsonb->>'amount')::bigint) AS amount, MAX(payload::jsonb->>'currency') AS currency
     FROM analytics_pending_payments WHERE site_id = ? GROUP BY product_id ORDER BY MAX(ts) DESC`,
  )
    .bind(c.get('site').id)
    .all();
  return c.json(r.results);
});
reports.post('/pending-payments', async (c) => {
  const b = await c.req.json<{ product_id?: string }>().catch(() => ({}) as { product_id?: string });
  if (!b.product_id || !/^pdt_[\w-]+$/.test(b.product_id)) return c.json({ error: 'product_id is required' }, 400);
  await learnDodoProducts(analyticsDb, c.get('site'), [b.product_id]);
  return c.json({ ok: true });
});
reports.post('/rematch', async (c) => c.json(await rematchPayments(analyticsDb, c.get('site'))));
reports.get('/realtime', async (c) => c.json(await realtime(analyticsDb, c.get('site'))));
reports.get('/customers', async (c) => c.json(await customers(makeCtx(c))));
reports.get('/visitors', async (c) => c.json(await visitors(makeCtx(c))));
reports.get('/visitors/:vid', async (c) =>
  c.json(await visitorProfile(analyticsDb, c.get('site'), c.req.param('vid'))),
);

reports.post('/notes', async (c) => {
  const b = await c.req
    .json<{ date?: string; time?: string; text?: string; icon?: string | null; url?: string | null }>()
    .catch(() => ({}) as { date?: string; time?: string; text?: string; icon?: string | null; url?: string | null });
  const site = c.get('site');
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, 280) : '';
  const day = typeof b.date === 'string' ? parseDay(b.date, site.timezone) : null;
  if (!text || day === null) return c.json({ error: 'A note needs a date and some text' }, 400);
  const t = typeof b.time === 'string' ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(b.time) : null;
  const ts = day + (t ? (+t[1] * 60 + +t[2]) * 60_000 : 0);
  const icon = typeof b.icon === 'string' && Object.hasOwn(NOTE_ICONS, b.icon) ? b.icon : null;
  let url: string | null = null;
  if (typeof b.url === 'string' && b.url.trim()) {
    try {
      const u = new URL(b.url.trim());
      if (u.protocol === 'https:' || u.protocol === 'http:') url = u.toString().slice(0, 500);
    } catch {}
    if (!url) return c.json({ error: 'The link must be a full http(s) URL' }, 400);
  }
  const count = await analyticsDb.prepare('SELECT COUNT(*) AS n FROM analytics_chart_notes WHERE site_id = ?').bind(site.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 2000) return c.json({ error: 'This site already has 2000 notes. Delete some first.' }, 400);
  const id = randomId(8);
  await analyticsDb.prepare('INSERT INTO analytics_chart_notes (id, site_id, ts, text, icon, url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, site.id, ts, text, icon, url, Date.now())
    .run();
  return c.json({ id, ts, text, icon, url });
});

reports.delete('/notes/:nid', async (c) => {
  await analyticsDb.prepare('DELETE FROM analytics_chart_notes WHERE id = ? AND site_id = ?').bind(c.req.param('nid'), c.get('site').id).run();
  return c.json({ ok: true });
});

reports.get('/funnels', async (c) => {
  const res = await analyticsDb.prepare('SELECT * FROM analytics_funnels WHERE site_id = ? ORDER BY created_at').bind(c.get('site').id).all();
  return c.json(res.results.map((f: any) => ({ ...f, steps: JSON.parse(f.steps) })));
});

reports.post('/funnels', async (c) => {
  const b = await c.req.json<{ name?: string; steps?: FunnelStep[] }>().catch(() => ({}) as { name?: string; steps?: FunnelStep[] });
  const steps = (b.steps ?? [])
    .filter((s) => (s.type === 'page' || s.type === 'goal') && typeof s.value === 'string' && s.value.trim())
    .slice(0, 10)
    .map((s) => ({ type: s.type, value: s.value.trim().slice(0, 200) }));
  if (!b.name?.trim() || steps.length < 2) return c.json({ error: 'A funnel needs a name and at least 2 steps' }, 400);
  const id = randomId(8);
  await analyticsDb.prepare('INSERT INTO analytics_funnels (id, site_id, name, steps, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, c.get('site').id, b.name.trim().slice(0, 100), JSON.stringify(steps), Date.now())
    .run();
  return c.json({ id, name: b.name.trim(), steps });
});

reports.delete('/funnels/:fid', async (c) => {
  await analyticsDb.prepare('DELETE FROM analytics_funnels WHERE id = ? AND site_id = ?').bind(c.req.param('fid'), c.get('site').id).run();
  return c.json({ ok: true });
});

reports.get('/funnels/:fid/stats', async (c) => {
  const f = await analyticsDb.prepare('SELECT * FROM analytics_funnels WHERE id = ? AND site_id = ?')
    .bind(c.req.param('fid'), c.get('site').id)
    .first<{ steps: string }>();
  if (!f) return c.json({ error: 'funnel not found' }, 404);
  return c.json(await funnel(makeCtx(c), JSON.parse(f.steps)));
});

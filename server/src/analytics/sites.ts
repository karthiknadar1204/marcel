import { Hono } from 'hono';
import { create, fields, createSite } from './registration';
import { z } from 'zod';
import { analyticsDb as db } from './database';
import { decrypt, encrypt, providers, type AppEnv, type Site } from './env';
import { randomId, sha256Hex } from './lib/crypto';
import { polarId } from './lib/polar';
import { newShareToken } from './share';
import { reports } from './reports';
import { pushRoutes } from './push';

const patch = fields.partial().extend({
  dodo_product_ids: z.string().max(4096).optional(),
  polar_product_ids: z.string().max(4096).optional(),
  razorpay_filter_ids: z.string().max(4096).optional(),
  ...Object.fromEntries(providers.map(provider => [`${provider}_webhook_secret`, z.string().max(512).optional()])),
});
function publicSite(site: Site) {
  const { id, name, domain, timezone, currency, created_at, environment, installed_at,
    dodo_product_ids, polar_product_ids, razorpay_filter_ids, share_token } = site;
  return { id, name, domain, timezone, currency, created_at, environment, installed_at,
    dodo_product_ids, polar_product_ids, razorpay_filter_ids, share_token,
    verified: JSON.parse(site.verified),
    ...Object.fromEntries(providers.map(provider => {
      const key = `${provider}_webhook_secret` as const;
      return [key, site[key] ? '••••••••' : null];
    })),
  };
}

const sites = new Hono<AppEnv>();

sites.get('/', async c => {
  const rows = await db.prepare('SELECT * FROM analytics_sites WHERE project_id = ? AND owner_id = ? ORDER BY environment')
    .bind(c.req.param('projectId'), c.get('userId')).all<Site>();
  return c.json(rows.results.map(publicSite));
});

sites.post('/', async c => {
  const input = create.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({error: 'Check the website domain, timezone and currency.'},400);
  const site = await createSite(c.req.param('projectId')!, c.get('userId'), input.data);
  if (!site) return c.json({error: 'Analytics is already enabled for this environment.'},409);
  return c.json(publicSite(site),201);
});

const siteRoutes = new Hono<AppEnv>();
siteRoutes.use('*',async (c,next) => {
  const site = await db.prepare('SELECT * FROM analytics_sites WHERE id = ? AND project_id = ? AND owner_id = ?')
    .bind(c.req.param('siteId'),c.req.param('projectId'),c.get('userId')).first<Site>();
  if (!site) return c.json({error: 'Analytics site not found.'},404);
  c.set('site',site);
  await next();
});
siteRoutes.get('/', c => c.json(publicSite(c.get('site'))));
siteRoutes.get('/key',async c => c.json({api_key: await decrypt(c.get('site').api_key)}));
siteRoutes.post('/rotate-key',async c => {
  const key = 'ml_' + randomId(24);
  await db.prepare('UPDATE analytics_sites SET api_key = ?, key_hash = ? WHERE id = ?')
    .bind(await encrypt(key), await sha256Hex(key), c.get('site').id).run();
  return c.json({api_key:key});
});

siteRoutes.patch('/', async c => {
  const result = patch.safeParse(await c.req.json().catch(() => null));
  if (!result.success) return c.json({error:'Invalid analytics settings.'},400);
  const b = result.data as Partial<Site>;
  const site = c.get('site');
  const values = new Map<string,string|null>();
  for (const field of ['name','domain','timezone','currency'] as const) {
    if (b[field]) values.set(field,b[field]);
  }
  const reset: string[] = [];
  for (const provider of providers) {
    const field = `${provider}_webhook_secret` as const;
    const secret = b[field]?.trim();
    if (secret === undefined || secret.includes('•')) continue;
    if (/\s/.test(secret)) return c.json({error:'Invalid webhook secret.'},400);
    values.set(field,secret ? await encrypt(secret) : null);
    reset.push(provider);
  }
  const next = {...site};
  if (typeof b.polar_product_ids === 'string') {
    const ids = b.polar_product_ids.split(/[\s,]+/).filter(Boolean).map(polarId);
    if (ids.some((id) => !id)) return c.json({ error: 'Enter Polar product IDs as UUIDs, separated by commas or spaces' }, 400);
    next.polar_product_ids = [...new Set(ids)].join(',') || null;
  }
  if (typeof b.razorpay_filter_ids === 'string') {
    const ids = b.razorpay_filter_ids.split(/[\s,]+/).filter(Boolean);
    if (ids.some((id) => !/^(plink|plan)_\w{4,64}$/.test(id))) {
      return c.json({ error: 'Enter Razorpay payment link (plink_…) or plan (plan_…) IDs, separated by commas or spaces' }, 400);
    }
    next.razorpay_filter_ids = [...new Set(ids)].join(',') || null;
  }
  if (typeof b.dodo_product_ids === 'string') {
    const ids = b.dodo_product_ids.split(/[\s,]+/).filter((x) => /^pdt_[\w-]+$/.test(x));
    next.dodo_product_ids = ids.join(',') || null;
  }

  for (const field of ['dodo_product_ids','polar_product_ids','razorpay_filter_ids'] as const) {
    if (typeof b[field] === 'string') values.set(field,next[field]);
  }
  if (!values.size) return c.json(publicSite(site));
  const sets = Array.from(values.keys(), k => `${k} = ?`);
  const updated = await db.prepare(`UPDATE analytics_sites SET ${sets.join(', ')},
    verified = (verified::jsonb - ?::text[])::text WHERE id = ? RETURNING *`)
    .bind(...values.values(),reset,site.id).first<Site>();
  if (!updated) return c.json({error:'Site not found.'},404);
  return c.json(publicSite(updated));
});

siteRoutes.post('/share',async c => {
  const input = z.object({enabled:z.boolean()}).safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({error:'Choose a sharing setting.'},400);
  const site = c.get('site');
  const token = input.data.enabled ? site.share_token ?? newShareToken() : null;
  await db.prepare('UPDATE analytics_sites SET share_token = ? WHERE id = ?').bind(token,site.id).run();
  return c.json({share_token:token});
});
siteRoutes.delete('/',async c => {
  await db.prepare('DELETE FROM analytics_sites WHERE id = ?').bind(c.get('site').id).run();
  return c.json({ok:true});
});
siteRoutes.route('/push',pushRoutes);
siteRoutes.route('/',reports);
sites.route('/:siteId',siteRoutes);

export {sites};

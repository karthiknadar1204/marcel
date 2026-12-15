import { type AnalyticsDatabase, type Statement, analyticsDb, analyticsEnv } from './database';
import { Hono, type Context, type Next } from 'hono';
import { currencyDecimals } from './lib/currency';

import type { AppEnv, Env } from './env';
import { sha256Hex } from './lib/crypto';
import {
  fromB64url,
  generateVapidKeys,
  importVapidKeys,
  isP256Point,
  isPushEndpoint,
  sendPush,
  type PushResult,
  type VapidKeys,
} from './lib/webpush';

export const PUSH_EVENTS = ['payment', 'renewal', 'refund'] as const;
export type PushEvent = (typeof PUSH_EVENTS)[number];

const MAX_FAILURES = 5;

const STALE_MS = 3600_000;
const BATCH = 50;

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

interface SubscriptionRow {
  id: string;
  site_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  label: string | null;
  events: string;
  muted_sites: string | null;
  created_at: number;
  last_ok_at: number | null;
  failures: number;
}

export interface PaymentRow {
  id: string;
  site_id: string;
  amount: number;
  currency: string;
  kind: string;
  renewal: number;
  name: string | null;
  email: string | null;
  site_name: string;
  owner_id: string | null;
  source: string | null;
  utm_campaign: string | null;
}

let keysPromise: Promise<VapidKeys> | null = null;

export function vapidKeys(db: AnalyticsDatabase): Promise<VapidKeys> {
  keysPromise ??= (async () => {
    let row = await db.prepare('SELECT public_key, private_jwk FROM analytics_push_keys WHERE id = 1').first<{ public_key: string; private_jwk: string }>();
    if (!row) {
      const fresh = await generateVapidKeys();
      await db.prepare('INSERT INTO analytics_push_keys (id, public_key, private_jwk) VALUES (1, ?, ?) ON CONFLICT DO NOTHING').bind(fresh.publicKey, fresh.privateJwk).run();
      row = await db.prepare('SELECT public_key, private_jwk FROM analytics_push_keys WHERE id = 1').first<{ public_key: string; private_jwk: string }>();
    }
    return importVapidKeys(row!.public_key, row!.private_jwk);
  })().catch((e) => {
    keysPromise = null;
    throw e;
  });
  return keysPromise;
}

function vapidSubject(env: Env, origin: string) {
  if (env.SUPPORT_EMAIL) return `mailto:${env.SUPPORT_EMAIL}`;
  return origin.startsWith('https://') ? origin : 'mailto:marcel@localhost';
}

export function paymentEvent(p: Pick<PaymentRow, 'kind' | 'amount' | 'renewal'>): PushEvent {
  if (p.kind === 'refund' || p.amount < 0) return 'refund';
  return p.renewal ? 'renewal' : 'payment';
}

export function formatMoney(minor: number, currency: string) {
  const amount = minor / 10 ** currencyDecimals(currency);
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, signDisplay: 'exceptZero' }).format(amount);
  } catch {
    return `${amount > 0 ? '+' : ''}${amount} ${currency}`;
  }
}

export function paymentMessage(p: PaymentRow): PushMessage {
  const event = paymentEvent(p);
  const money = formatMoney(p.amount, p.currency);
  const title =
    event === 'refund' ? `↩️ Refund ${money} · ${p.site_name}` : event === 'renewal' ? `🔁 Renewal ${money} · ${p.site_name}` : `💰 ${money} · ${p.site_name}`;
  const who = p.name || p.email || 'Someone';
  let from = 'source unknown';
  if (p.source) from = p.source === 'Direct/None' ? 'direct visit' : `via ${p.source}`;
  if (p.utm_campaign) from += ` (${p.utm_campaign})`;
  return { title, body: `${who} · ${from}`, url: '/', tag: `payment-${p.id}` };
}

export function wants(sub: Pick<SubscriptionRow, 'events' | 'muted_sites'>, event: PushEvent, siteId: string): boolean {
  if (!sub.events.split(',').includes(event)) return false;
  return !parseMuted(sub.muted_sites).includes(siteId);
}

function parseMuted(value: string | null): string[] {
  try {
    const list = JSON.parse(value ?? '[]');
    return Array.isArray(list) ? list.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

async function recordResults(db: AnalyticsDatabase, results: Map<string, PushResult>) {
  const now = Date.now();
  const stmts: Statement[] = [];
  for (const [id, result] of results) {
    if (result === 'gone') stmts.push(db.prepare('DELETE FROM analytics_push_subscriptions WHERE id = ?').bind(id));
    else if (result === 'ok') stmts.push(db.prepare('UPDATE analytics_push_subscriptions SET last_ok_at = ?, failures = 0 WHERE id = ?').bind(now, id));
    else stmts.push(db.prepare('UPDATE analytics_push_subscriptions SET failures = failures + 1 WHERE id = ?').bind(id));
  }
  if (!stmts.length) return;
  stmts.push(db.prepare('DELETE FROM analytics_push_subscriptions WHERE failures >= ?').bind(MAX_FAILURES));
  await db.batch(stmts);
}

function merge(results: Map<string, PushResult>, id: string, r: PushResult) {
  const prev = results.get(id);
  if (prev === 'ok' || prev === 'gone') return;
  if (!prev || r !== 'retry') results.set(id, r);
}

export async function flushPush(env: Env, origin: string): Promise<number> {
  const db = env.DB;
  const claimed = await db
    .prepare(
      `DELETE FROM analytics_push_outbox WHERE (site_id, payment_id) IN (SELECT site_id, payment_id FROM analytics_push_outbox ORDER BY created_at LIMIT ${BATCH})
       RETURNING site_id, payment_id, created_at`,
    )
    .all<{ site_id: string; payment_id: string; created_at: number }>();
  const ids = claimed.results.filter((r) => r.created_at > Date.now() - STALE_MS).map((r) => [r.site_id, r.payment_id]);
  if (!ids.length) return 0;

  const [payments, subs] = await Promise.all([
    db
      .prepare(
        `SELECT p.id, p.site_id, p.amount, p.currency, p.kind, p.renewal, p.name, p.email,
                s.name AS site_name, s.owner_id, se.source, se.utm_campaign
         FROM analytics_payments p
         JOIN analytics_sites s ON s.id = p.site_id
         LEFT JOIN analytics_sessions se ON se.site_id = p.site_id AND se.id = p.session_id
         WHERE (p.site_id, p.id) IN (${ids.map(() => '(?, ?)').join(',')})`,
      )
      .bind(...ids.flat())
      .all<PaymentRow>(),
    db
      .prepare('SELECT * FROM analytics_push_subscriptions WHERE site_id = ANY(?::text[])')
      .bind([...new Set(ids.map(([siteId]) => siteId))])
      .all<SubscriptionRow>(),
  ]);
  if (!subs.results.length) return 0;

  const keys = await vapidKeys(db);
  const subject = vapidSubject(env, origin);
  const results = new Map<string, PushResult>();
  const sends: Promise<void>[] = [];
  for (const p of payments.results) {
    const event = paymentEvent(p);
    const message = paymentMessage(p);
    const topic = (await sha256Hex(p.id)).slice(0, 32);
    for (const sub of subs.results) {
      if (sub.site_id !== p.site_id || !wants(sub, event, p.site_id)) continue;
      sends.push(sendPush(sub, message, keys, subject, { topic }).then((r) => merge(results, sub.id, r)));
    }
  }
  await Promise.all(sends);
  await recordResults(db, results);
  return sends.length;
}

export const flushPushAfter = async (c: Context<AppEnv>, next: Next) => {
  await next();
  if (c.res.status >= 300) return;
  const origin = new URL(c.req.url).origin;
  void flushPush(analyticsEnv, origin).catch(() => console.error('Payment notification failed'));
};

export const pushRoutes = new Hono<AppEnv>();

pushRoutes.get('/key', async (c) => c.json({ publicKey: (await vapidKeys(analyticsDb)).publicKey }));

const publicSub = (s: SubscriptionRow) => ({
  id: s.id,
  endpoint: s.endpoint,
  label: s.label,
  events: s.events.split(',').filter(Boolean),
  mutedSites: parseMuted(s.muted_sites),
  createdAt: s.created_at,
  lastOkAt: s.last_ok_at,
});

async function ownSub(c: Context<AppEnv>) {
  return analyticsDb.prepare('SELECT * FROM analytics_push_subscriptions WHERE id = ? AND site_id = ?')
    .bind(c.req.param('id'), c.get('site').id)
    .first<SubscriptionRow>();
}

pushRoutes.get('/subscriptions', async (c) => {
  const rows = await analyticsDb.prepare('SELECT * FROM analytics_push_subscriptions WHERE site_id = ? ORDER BY created_at').bind(c.get('site').id).all<SubscriptionRow>();
  return c.json(rows.results.map(publicSub));
});

pushRoutes.post('/subscriptions', async (c) => {
  const body = await c.req.json<{endpoint?:string;keys?:{p256dh?:string;auth?:string};label?:string}>().catch(() => null);
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : '';
  const p256dh = typeof body?.keys?.p256dh === 'string' ? body.keys.p256dh : '';
  const auth = typeof body?.keys?.auth === 'string' ? body.keys.auth : '';
  if (!isPushEndpoint(endpoint)) return c.json({ error: 'unsupported push service' }, 400);
  try {
    if (!isP256Point(fromB64url(p256dh)) || fromB64url(auth).length !== 16) throw new Error();
  } catch {
    return c.json({ error: 'invalid subscription keys' }, 400);
  }
  const label = typeof body?.label === 'string' ? body.label.slice(0, 80) : null;
  const id = (await sha256Hex(c.get('site').id + endpoint)).slice(0, 32);
  await analyticsDb.prepare(
    `INSERT INTO analytics_push_subscriptions (id, site_id, endpoint, p256dh, auth, label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (site_id, endpoint) DO UPDATE SET site_id = excluded.site_id, p256dh = excluded.p256dh, auth = excluded.auth,
       label = COALESCE(excluded.label, analytics_push_subscriptions.label), failures = 0`,
  )
    .bind(id, c.get('site').id, endpoint, p256dh, auth, label, Date.now())
    .run();
  const row = await analyticsDb.prepare('SELECT * FROM analytics_push_subscriptions WHERE id = ?').bind(id).first<SubscriptionRow>();
  return c.json(publicSub(row!));
});

pushRoutes.patch('/subscriptions/:id', async (c) => {
  const sub = await ownSub(c);
  if (!sub) return c.json({ error: 'not found' }, 404);
  const body = await c.req.json<{events?:string[];site?:string;muted?:boolean}>().catch(() => null);
  if (!body) return c.json({error:'Invalid preferences'}, 400);
  let events = sub.events;
  if (Array.isArray(body.events)) {
    events = PUSH_EVENTS.filter((e) => body.events?.includes(e)).join(',');
  }
  let muted = parseMuted(sub.muted_sites);
  if (typeof body.site === 'string' && typeof body.muted === 'boolean') {
    muted = muted.filter((s) => s !== body.site);
    if (body.muted) muted.push(body.site);
  }
  await analyticsDb.prepare('UPDATE analytics_push_subscriptions SET events = ?, muted_sites = ? WHERE id = ?')
    .bind(events, muted.length ? JSON.stringify(muted) : null, sub.id)
    .run();
  return c.json(publicSub({ ...sub, events, muted_sites: muted.length ? JSON.stringify(muted) : null }));
});

pushRoutes.delete('/subscriptions/:id', async (c) => {
  await analyticsDb.prepare('DELETE FROM analytics_push_subscriptions WHERE id = ? AND site_id = ?').bind(c.req.param('id'), c.get('site').id).run();
  return c.json({ ok: true });
});

pushRoutes.post('/subscriptions/:id/test', async (c) => {
  const sub = await ownSub(c);
  if (!sub) return c.json({ error: 'not found' }, 404);
  const message: PushMessage = { title: '🔔 Marcel Analytics', body: 'Notifications work on this device.', url: '/', tag: 'test' };
  const result = await sendPush(sub, message, await vapidKeys(analyticsDb), vapidSubject(analyticsEnv, new URL(c.req.url).origin), { ttl: 300 });
  await recordResults(analyticsDb, new Map([[sub.id, result]]));
  if (result === 'ok') return c.json({ ok: true });
  return c.json({ error: result === 'gone' ? 'This device is no longer subscribed. Turn notifications on again.' : 'The push service refused the message. Try again.' }, 502);
});

export function enqueuePayment(statement: string) {
  return `WITH payment AS (
    ${statement}
    RETURNING id, site_id, ts, (xmax = 0) AS fresh
  )
  INSERT INTO analytics_push_outbox (payment_id,site_id,created_at)
  SELECT id,site_id,ts FROM payment WHERE fresh AND EXISTS
    (SELECT 1 FROM analytics_push_subscriptions s WHERE s.site_id = payment.site_id)
  ON CONFLICT DO NOTHING`;
}

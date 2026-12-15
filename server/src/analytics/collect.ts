import { type AnalyticsDatabase, type Statement, analyticsDb } from './database';
import type { Context } from 'hono';
import { classify } from './lib/sources';
import { polarCheckoutId } from './lib/polar';
import { razorpayPaymentId } from './lib/razorpay';

import { getSite, type AppEnv, type Site } from './env';
import { cookielessIds, type VisitHints } from './cookieless';

import { isBot, parseUA } from './lib/ua';
import { creditedSessionSql, dodoProductOfLink, learnDodoProducts } from './payments';

const TYPES = new Set(['pageview', 'goal', 'outbound', 'ping', 'identify']);
const MAX_PING_MS = 10 * 60_000;

interface Payload {
  w: string;
  t: string;
  u: string;
  r?: string;
  vid: string;
  sid: string;

  ck?: number;
  sw?: number;
  n?: string;
  p?: Record<string, unknown>;
  d?: number;
}

const clip = (s: unknown, n = 255): string | null =>
  typeof s === 'string' && s.trim() ? s.trim().slice(0, n) : null;

const isId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{8,64}$/.test(s);

export function normalizePath(pathname: string): string {
  let p = pathname || '/';
  try {
    p = decodeURI(p);
  } catch {}
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p.slice(0, 500);
}

function stripWww(h: string) {
  return h.replace(/^www\./, '').toLowerCase();
}

export function belongsTo(hostname: string, domain: string): boolean {
  const h = stripWww(hostname);
  const d = stripWww(domain);
  return h === d || h.endsWith('.' + d);
}

export async function handleEvent(c: Context<AppEnv>) {
  const raw = await c.req.text();
  if (raw.length > 8192) return c.body(null, 413);
  let body: Payload;
  try {
    body = JSON.parse(raw);
  } catch {
    return c.body(null, 400);
  }
  if (!body || !isId(body.w) || !TYPES.has(body.t)) return c.body(null, 400);
  const cookieless = body.ck === 1;
  if (!cookieless && (!isId(body.vid) || !isId(body.sid))) return c.body(null, 400);

  const ua = c.req.header('user-agent') ?? '';
  if (isBot(ua)) return c.body(null, 202);

  const site = await getSite(analyticsDb, body.w);
  if (!site) return c.body(null, 404);


  let url: URL;
  try {
    url = new URL(body.u);
  } catch {
    return c.body(null, 400);
  }
  if (stripWww(url.hostname) !== stripWww(site.domain)) return c.body(null, 403);


  const now = Date.now();
  const geo = geoOf(c);
  if (cookieless) {
    Object.assign(body, await cookielessIds(analyticsDb, site.id, c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0] ?? '', ua, now, visitHints(body, site, ua, geo)));
  }
  await ingest(analyticsDb, site, body, url, ua, geo, now);
  if (!site.installed_at && body.t === 'pageview') {
    await analyticsDb.prepare('UPDATE analytics_sites SET installed_at = ? WHERE id = ? AND installed_at IS NULL').bind(now, site.id).run();
  }
  if (cookieless) return c.json({ vid: body.vid, sid: body.sid }, 202);
  return c.body(null, 202);
}

function visitHints(body: Payload, site: Site, ua: string, geo: Geo): VisitHints {
  const hints: VisitHints = { sid: isId(body.sid) ? body.sid : undefined };
  if (body.t === 'pageview' && body.r) {
    try {
      const r = new URL(body.r);
      if (/^https?:$/.test(r.protocol) && belongsTo(r.hostname, site.domain)) {
        const { browser, os, device } = parseUA(ua, Number(body.sw) || undefined);
        hints.from = { path: normalizePath(r.pathname), browser, os, device, country: geo.country, city: geo.city };
      }
    } catch {}
  }
  return hints;
}

export interface Geo {
  country: string | null;
  region: string | null;
  city: string | null;
  lat: number | null;
  lon: number | null;
}

function coord(v: unknown, max: number): number | null {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 100) / 100 : null;
}

function geoOf(c: Context<AppEnv>): Geo {
  const h = (n: string) => {
    const v = c.req.header(n);
    try {
      return v ? decodeURIComponent(v) : null;
    } catch {
      return v ?? null;
    }
  };
  if (h('x-vercel-ip-country')) {
    return {
      country: h('x-vercel-ip-country'),
      region: h('x-vercel-ip-country-region'),
      city: h('x-vercel-ip-city'),
      lat: coord(h('x-vercel-ip-latitude'), 90),
      lon: coord(h('x-vercel-ip-longitude'), 180),
    };
  }
  return { country: null, region: null, city: null, lat: null, lon: null };
}

export async function ingest(
  db: AnalyticsDatabase,
  site: Site,
  body: Payload,
  url: URL,
  ua: string,
  geo: Geo,
  now: number,
) {
  const path = normalizePath(url.pathname);
  const { t, vid, sid } = body;

  if (t === 'ping') {
    const ms = Math.max(0, Math.min(MAX_PING_MS, Math.round(Number(body.d) || 0)));
    await db
      .prepare('UPDATE analytics_sessions SET duration = duration + ?, last_seen_at = ? WHERE site_id = ? AND id = ?')
      .bind(ms, now, site.id, sid)
      .run();
    return;
  }

  if (t === 'identify') {
    const p = body.p ?? {};
    await db.batch([
      db.prepare('INSERT INTO analytics_visitors (site_id, id, first_seen) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(site.id, vid, now),
      db
        .prepare(
          'UPDATE analytics_visitors SET user_id = COALESCE(?, user_id), email = COALESCE(?, email), name = COALESCE(?, name) WHERE site_id = ? AND id = ?',
        )
        .bind(clip(p.user_id, 128), clip(p.email, 200)?.toLowerCase() ?? null, clip(p.name, 128), site.id, vid),
    ]);
    return;
  }

  const existing = await db
    .prepare('SELECT 1 FROM analytics_sessions WHERE site_id = ? AND id = ?')
    .bind(site.id, sid)
    .first();

  const stmts: Statement[] = [];
  if (!existing) {
    stmts.push(...newSession(db, site, body, url, path, ua, geo, now));
  }

  if (t === 'pageview') {
    if (existing) {
      stmts.push(
        db
          .prepare('UPDATE analytics_sessions SET pageviews = pageviews + 1, exit_page = ?, last_seen_at = ? WHERE site_id = ? AND id = ?')
          .bind(path, now, site.id, sid),
      );
    }
    stmts.push(insertEvent(db, site.id, sid, vid, now, 'pageview', null, path, null));
    stmts.push(...claimPayment(db, site.id, vid, url, now));
  } else if (t === 'goal') {
    const name = clip(body.n, 64);
    if (!name) return;
    const props = body.p && typeof body.p === 'object' ? JSON.stringify(body.p).slice(0, 1000) : null;
    stmts.push(
      db.prepare('UPDATE analytics_sessions SET goals = goals + 1, last_seen_at = ? WHERE site_id = ? AND id = ?').bind(now, site.id, sid),
      insertEvent(db, site.id, sid, vid, now, 'goal', name, path, props),
    );
  } else if (t === 'outbound') {
    const target = clip(body.n, 500);
    if (!target) return;
    stmts.push(
      db.prepare('UPDATE analytics_sessions SET last_seen_at = ? WHERE site_id = ? AND id = ?').bind(now, site.id, sid),
      insertEvent(db, site.id, sid, vid, now, 'outbound', target, path, null),
    );
  }
  await db.batch(stmts);

  const product = t === 'outbound' ? dodoProductOfLink(String(body.n ?? '')) : null;
  const paid = t === 'pageview' ? url.searchParams.get('payment_id') : null;
  if (product || (paid && /^pay_[\w-]{4,64}$/.test(paid))) await learnDodoProducts(db, site, product ? [product] : [], paid);
}

function claimPayment(db: AnalyticsDatabase, siteId: string, vid: string, url: URL, now: number): Statement[] {
  const q = url.searchParams;
  const legacyId = q.get('payment_id') ?? q.get('subscription_id') ?? q.get('session_id');
  const legacy = legacyId && /^(pay|sub)_[\w-]{4,64}$|^cs_(test|live)_\w{4,200}$/.test(legacyId);
  const razorpay = q.get('razorpay_payment_id');
  const razorpayId = razorpay && /^pay_\w{4,64}$/.test(razorpay) ? razorpayPaymentId(razorpay) : null;
  const paymentId = legacy ? legacyId : razorpayId ?? polarCheckoutId(q.get('checkout_id'));
  if (!paymentId) return [];
  const match = legacy
    ? '? IN (id, subscription_id, checkout_id)'
    : razorpayId
      ? "provider = 'razorpay' AND id = ?"
      : "provider = 'polar' AND checkout_id = ?";
  return [
    db
      .prepare('INSERT INTO analytics_payment_claims (site_id, payment_id, visitor_id, ts) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(siteId, paymentId, vid, now),
    db
      .prepare(
        `UPDATE analytics_payments SET visitor_id = ?, matched_by = 'return_page',
           session_id = (${creditedSessionSql()})
         WHERE site_id = ? AND ${match} AND visitor_id IS NULL`,
      )
      .bind(vid, siteId, vid, now + 60_000, siteId, paymentId),
    db
      .prepare(
        `UPDATE analytics_visitors SET email = COALESCE(email, (SELECT email FROM analytics_payments WHERE site_id = ? AND ${match} LIMIT 1)),
           name = COALESCE(name, (SELECT name FROM analytics_payments WHERE site_id = ? AND ${match} LIMIT 1))
         WHERE site_id = ? AND id = ?`,
      )
      .bind(siteId, paymentId, siteId, paymentId, siteId, vid),
  ];
}

function insertEvent(
  db: AnalyticsDatabase,
  siteId: string,
  sid: string,
  vid: string,
  ts: number,
  type: string,
  name: string | null,
  path: string,
  props: string | null,
) {
  return db
    .prepare('INSERT INTO analytics_events (site_id, session_id, visitor_id, ts, type, name, path, props) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(siteId, sid, vid, ts, type, name, path, props);
}

function newSession(
  db: AnalyticsDatabase,
  site: Site,
  body: Payload,
  url: URL,
  path: string,
  ua: string,
  geo: Geo,
  now: number,
): Statement[] {
  let referrer: string | null = null;
  let referrerDomain: string | null = null;
  if (body.r) {
    try {
      const r = new URL(body.r);
      if (/^https?:$/.test(r.protocol) && !belongsTo(r.hostname, site.domain)) {
        referrerDomain = stripWww(r.hostname);
        referrer = (r.hostname + normalizePath(r.pathname)).slice(0, 500);
      }
    } catch {
      const m = /^android-app:\/\/([\w.]+)/.exec(body.r);
      if (m) referrerDomain = m[1];
    }
  }
  const q = url.searchParams;
  const utm = {
    source: clip(q.get('utm_source'), 100),
    medium: clip(q.get('utm_medium'), 100),
    campaign: clip(q.get('utm_campaign'), 200),
    term: clip(q.get('utm_term'), 200),
    content: clip(q.get('utm_content'), 200),
  };
  const ref = clip(q.get('ref') ?? q.get('via'), 100);
  const { source, channel } = classify({ referrerDomain, utmSource: utm.source, utmMedium: utm.medium, ref });
  const { browser, os, device } = parseUA(ua, Number(body.sw) || undefined);
  const pageviews = body.t === 'pageview' ? 1 : 0;

  return [
    db.prepare('INSERT INTO analytics_visitors (site_id, id, first_seen) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(site.id, body.vid, now),
    db
      .prepare(
        `INSERT INTO analytics_sessions (site_id, id, visitor_id, started_at, last_seen_at, pageviews, hostname, entry_page, exit_page,
          referrer, referrer_domain, source, channel, utm_source, utm_medium, utm_campaign, utm_term, utm_content, ref,
          country, region, city, browser, os, device, lat, lon)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      )
      .bind(
        site.id,
        body.sid,
        body.vid,
        now,
        now,
        stripWww(url.hostname),
        path,
        path,
        referrer,
        referrerDomain,
        source,
        channel,
        utm.source,
        utm.medium,
        utm.campaign,
        utm.term,
        utm.content,
        ref,
        geo.country,
        geo.region,
        geo.city,
        browser,
        os,
        device,
        geo.lat,
        geo.lon,
      ),
    ...(pageviews
      ? [db.prepare('UPDATE analytics_sessions SET pageviews = pageviews + 1 WHERE site_id = ? AND id = ?').bind(site.id, body.sid)]
      : []),
  ];
}

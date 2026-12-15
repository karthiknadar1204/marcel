import { type AnalyticsDatabase } from './database';
const SESSION_MS = 30 * 60_000;

const LOOKBACK_MS = 3 * 60 * 60_000;

const COOKIELESS_VID = "visitor_id LIKE 'c%' AND length(visitor_id) = 32";

export function ipKey(ip: string): string {
  const s = ip.trim().toLowerCase().replace(/%.*$/, '');
  if (!s.includes(':')) return s;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (mapped) return mapped[1];
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return groups.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(':') + '::/64';
}

export const dayKey = (now: number) => new Date(now).toISOString().slice(0, 10);

let cached: { day: string; salt: string } | null = null;

export async function dailySalt(db: AnalyticsDatabase, now: number): Promise<string> {
  const day = dayKey(now);
  if (cached?.day === day) return cached.salt;
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  const [, , row] = await db.batch<{ salt: string }>([
    db.prepare('INSERT INTO analytics_salts (day, salt) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(day, fresh),
    db.prepare('DELETE FROM analytics_salts WHERE day < ?').bind(day),
    db.prepare('SELECT salt FROM analytics_salts WHERE day = ?').bind(day),
  ]);
  const salt = row.results[0]?.salt ?? fresh;
  cached = { day, salt };
  return salt;
}

export async function cookielessVisitorId(salt: string, siteId: string, ip: string, ua: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${siteId}|${ipKey(ip)}|${ua}`));
  return 'c' + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 31);
}

export interface VisitHints {

  sid?: string;

  from?: { path: string; browser: string | null; os: string | null; device: string | null; country: string | null; city: string | null };
}

export async function cookielessIds(
  db: AnalyticsDatabase,
  siteId: string,
  ip: string,
  ua: string,
  now: number,
  hints: VisitHints = {},
): Promise<{ vid: string; sid: string }> {
  const since = now - SESSION_MS;
  if (hints.sid) {
    const known = await db
      .prepare(`SELECT visitor_id FROM analytics_sessions WHERE site_id = ? AND id = ? AND last_seen_at > ? AND ${COOKIELESS_VID}`)
      .bind(siteId, hints.sid, since)
      .first<{ visitor_id: string }>();
    if (known) return { vid: known.visitor_id, sid: hints.sid };
  }

  const vid = await cookielessVisitorId(await dailySalt(db, now), siteId, ip, ua);
  const open = await db
    .prepare('SELECT id FROM analytics_sessions WHERE site_id = ? AND visitor_id = ? AND last_seen_at > ? ORDER BY last_seen_at DESC LIMIT 1')
    .bind(siteId, vid, since)
    .first<{ id: string }>();
  if (open) return { vid, sid: open.id };

  const f = hints.from;
  if (f) {
    const { results } = await db
      .prepare(
        `SELECT id, visitor_id FROM analytics_sessions
         WHERE site_id = ? AND started_at > ? AND exit_page = ? AND last_seen_at > ? AND ${COOKIELESS_VID}
           AND browser IS NOT DISTINCT FROM ? AND os IS NOT DISTINCT FROM ? AND device IS NOT DISTINCT FROM ? AND country IS NOT DISTINCT FROM ? AND city IS NOT DISTINCT FROM ?
         LIMIT 2`,
      )
      .bind(siteId, now - LOOKBACK_MS, f.path, since, f.browser, f.os, f.device, f.country, f.city)
      .all<{ id: string; visitor_id: string }>();
    if (results.length === 1) return { vid: results[0].visitor_id, sid: results[0].id };
  }
  return { vid, sid: crypto.randomUUID() };
}

export function resetSaltCache() {
  cached = null;
}

import { type AnalyticsDatabase, analyticsDb } from './database';
import type { Context } from 'hono';
import { getSite, type AppEnv, type Site } from './env';
import { sha256Hex } from './lib/crypto';
import { belongsTo, normalizePath } from './collect';
import { isBot } from './lib/ua';
import { bucketLabels, bucketSql, tzOffset, resolveRange } from './lib/time';

export const MAX_BODY = 256 * 1024;

export function classifyBot(ua: string): { bot: string; category: string } | null {
  const rules: [RegExp, string, string][] = [
    [/ChatGPT-User/i, 'ChatGPT-User', 'AI assistant'],
    [/Claude-User/i, 'Claude-User', 'AI assistant'],
    [/Perplexity-User/i, 'Perplexity-User', 'AI assistant'],
    [/Meta-ExternalFetcher/i, 'Meta-ExternalFetcher', 'AI assistant'],
    [/MistralAI-User/i, 'MistralAI-User', 'AI assistant'],
    [/DuckAssistBot/i, 'DuckAssistBot', 'AI assistant'],
    [/GPTBot/i, 'GPTBot', 'AI training'],
    [/ClaudeBot/i, 'ClaudeBot', 'AI training'],
    [/Bytespider/i, 'Bytespider', 'AI training'],
    [/Meta-ExternalAgent/i, 'Meta-ExternalAgent', 'AI training'],
    [/FacebookBot/i, 'FacebookBot', 'AI training'],
    [/CCBot/i, 'CCBot', 'AI training'],
    [/OAI-SearchBot/i, 'OAI-SearchBot', 'AI search'],
    [/Claude-SearchBot/i, 'Claude-SearchBot', 'AI search'],
    [/PerplexityBot/i, 'PerplexityBot', 'AI search'],
    [/Amazonbot/i, 'Amazonbot', 'AI search'],
    [/Googlebot/i, 'Googlebot', 'Search engine'],
    [/bingbot/i, 'Bingbot', 'Search engine'],
    [/DuckDuckBot/i, 'DuckDuckBot', 'Search engine'],
    [/Baiduspider/i, 'Baiduspider', 'Search engine'],
    [/YandexBot/i, 'YandexBot', 'Search engine'],
    [/Applebot/i, 'Applebot', 'Search engine'],
    [/PetalBot/i, 'PetalBot', 'Search engine'],
    [/facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|Discordbot|TelegramBot|WhatsApp/i, 'Link preview', 'Preview'],
    [/AhrefsBot|SemrushBot|MJ12bot|DotBot/i, 'SEO crawler', 'SEO'],
  ];
  const rule = rules.find(([re]) => re.test(ua));
  if (rule) return { bot: rule[1], category: rule[2] };
  return ua && isBot(ua) ? { bot: 'Other bot', category: 'Other' } : null;
}

const MAX_BATCH = 100;

const RETENTION_MS = 400 * 86_400_000;

const SLOT = 15 * 60_000;

export async function collectBot(c: Context<AppEnv>) {
  const key = /^Bearer\s+(.+)$/i.exec(c.req.header('authorization') ?? '')?.[1];
  if (!key) return c.json({ error: 'Invalid API key' }, 401);
  const keyed = await analyticsDb.prepare('SELECT id FROM analytics_sites WHERE key_hash = ?').bind(await sha256Hex(key)).first<Pick<Site, 'id'>>();
  if (!keyed) return c.json({ error: 'Invalid API key' }, 401);
  const site = await getSite(analyticsDb, keyed.id);
  if (!site) return c.body(null, 202);
  const raw = await c.req.text();
  if (raw.length > MAX_BODY) return c.json({ error: 'Payload too large' }, 413);
  let b: { url?: unknown; user_agent?: unknown; hits?: unknown };
  try { b = JSON.parse(raw); } catch { return c.json({ error: 'Invalid JSON' }, 400); }
  if (!b || typeof b !== 'object') return c.json({ error: 'Expected url and user_agent strings' }, 400);
  const reports: unknown[] = Array.isArray(b.hits) ? b.hits : [b];
  if (!reports.length || reports.length > MAX_BATCH) return c.json({ error: `Send 1 to ${MAX_BATCH} hits per request` }, 400);

  const now = Date.now();
  const slot = Math.floor(now / SLOT) * SLOT;
  const counts = new Map<string, { bot: string; category: string; hostname: string; path: string; n: number }>();
  for (const r of reports as { url?: unknown; user_agent?: unknown }[]) {
    if (!r || typeof r.url !== 'string' || typeof r.user_agent !== 'string' || r.user_agent.length > 1024)
      return c.json({ error: 'Expected url and user_agent strings' }, 400);
    let url: URL;
    try { url = new URL(r.url); } catch { return c.json({ error: 'Invalid URL' }, 400); }
    if (!/^https?:$/.test(url.protocol) || !belongsTo(url.hostname, site.domain))
      return c.json({ error: 'URL must belong to this site' }, 403);
    const bot = classifyBot(r.user_agent);
    if (!bot) continue;
    const path = normalizePath(url.pathname);
    const k = `${bot.bot}\n${url.hostname}\n${path}`;
    const cur = counts.get(k);
    if (cur) cur.n++;
    else counts.set(k, { ...bot, hostname: url.hostname, path, n: 1 });
  }
  if (!counts.size) return c.body(null, 202);

  const db = analyticsDb;
  const stmts = [...counts.values()].map((h) =>
    db
      .prepare(
        `INSERT INTO analytics_bot_hits (site_id, slot, bot, hostname, path, category, requests, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (site_id, slot, bot, hostname, path) DO UPDATE SET requests = analytics_bot_hits.requests + excluded.requests, last_seen = excluded.last_seen`,
      )
      .bind(site.id, slot, h.bot, h.hostname, h.path, h.category, h.n, now),
  );
  if (Math.random() < 0.005) stmts.push(db.prepare('DELETE FROM analytics_bot_hits WHERE site_id = ? AND slot < ?').bind(site.id, now - RETENTION_MS));
  await db.batch(stmts);
  return c.body(null, 202);
}

export const BOT_GROUPS: Readonly<Record<string, string[]>> = {
  answers: ['AI assistant'], indexing: ['AI search', 'Search engine'], training: ['AI training'], other: ['Other', 'SEO', 'Preview'],
};

export class BotFilterError extends Error {}

export function botWhere(site: Site, range: { from: number; to: number }, f: { bots?: unknown; pages?: unknown; group?: string }) {
  let where = 'site_id = ? AND slot >= ? AND slot < ?';
  const params: (string | number)[] = [site.id, Math.floor(range.from / SLOT) * SLOT, range.to];
  for (const [values, column] of [[f.bots, 'bot'], [f.pages, 'path']] as const) {
    if (values === undefined) continue;
    if (!Array.isArray(values) || values.length > 100 || values.some(v => typeof v !== 'string' || v.length > 500))
      throw new BotFilterError('Invalid bot filters');
    if (!values.length) where += ' AND 0';
    else {
      where += ` AND ${column} IN (SELECT value FROM jsonb_array_elements_text(?::jsonb))`;
      params.push(JSON.stringify(values));
    }
  }
  if (f.group) {
    if (!Object.hasOwn(BOT_GROUPS, f.group)) throw new BotFilterError('Invalid bot category');
    where += ` AND category IN (${BOT_GROUPS[f.group].map(() => '?').join(',')})`;
    params.push(...BOT_GROUPS[f.group]);
  }
  return { where, params };
}

export async function botSummary(db: AnalyticsDatabase, site: Site, q: { period?: string; from?: string; to?: string; granularity?: string },
  f: { bots?: unknown; pages?: unknown; group?: string }, limit: number) {
  const range = resolveRange(q, site.timezone, site.created_at);
  const { where, params } = botWhere(site, range, f);
  const offset = tzOffset(site.timezone, range.to);
  const bucket = bucketSql('slot', range.granularity, offset);
  const [total, bots, pages, trend, recent] = await db.batch([
    db.prepare(`SELECT COALESCE(SUM(requests), 0) AS requests, COUNT(DISTINCT bot) AS bots, COUNT(DISTINCT path) AS pages FROM analytics_bot_hits WHERE ${where}`).bind(...params),
    db.prepare(`SELECT bot, category, SUM(requests) AS requests, COUNT(DISTINCT path) AS pages FROM analytics_bot_hits WHERE ${where} GROUP BY bot, category ORDER BY requests DESC, bot LIMIT ?`).bind(...params, limit),
    db.prepare(`SELECT hostname, path, SUM(requests) AS requests, COUNT(DISTINCT bot) AS bots FROM analytics_bot_hits WHERE ${where} GROUP BY hostname, path ORDER BY requests DESC, path LIMIT ?`).bind(...params, limit),
    db.prepare(`SELECT ${bucket} AS bucket, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where} GROUP BY bucket`).bind(...params),
    db.prepare(`SELECT MAX(last_seen) AS last_seen, bot, hostname, path FROM analytics_bot_hits WHERE ${where} GROUP BY bot, hostname, path ORDER BY last_seen DESC LIMIT 10`).bind(...params),
  ]);
  const by = new Map((trend.results as { bucket: string; requests: number }[]).map(r => [r.bucket, r.requests]));
  return {
    range,
    total: total.results[0] as { requests: number; bots: number; pages: number },
    bots: bots.results, pages: pages.results, recent: recent.results,
    trend: bucketLabels(range, offset).map(b => ({ bucket: b, requests: by.get(b) ?? 0 })),
  };
}

export async function botStats(c: Context<AppEnv>) {
  const site = c.get('site');
  const range = resolveRange(c.req.query(), site.timezone, site.created_at);
  let where: string, params: (string | number)[];
  try {
    const parse = (raw: string | undefined) => (raw === undefined ? undefined : JSON.parse(raw));
    ({ where, params } = botWhere(site, range, {
      bots: parse(c.req.query('bot_names')), pages: parse(c.req.query('page_paths')), group: c.req.query('bot_group') || undefined,
    }));
  } catch (e) {
    return c.json({ error: e instanceof BotFilterError ? e.message : 'Invalid bot filters' }, 400);
  }
  const offset = tzOffset(site.timezone, range.to);
  const bucket = bucketSql('slot', range.granularity, offset);
  const [total, bots, pages, recent, traffic, pageBots, pageTraffic] = await analyticsDb.batch([
    analyticsDb.prepare(`SELECT COALESCE(SUM(requests), 0) AS requests, COUNT(DISTINCT bot) AS bots FROM analytics_bot_hits WHERE ${where}`).bind(...params),
    analyticsDb.prepare(`SELECT bot, category, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where} GROUP BY bot, category ORDER BY requests DESC, bot LIMIT 100`).bind(...params),
    analyticsDb.prepare(`SELECT path, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where} GROUP BY path ORDER BY requests DESC, path LIMIT 100`).bind(...params),
    analyticsDb.prepare(`SELECT MAX(last_seen) AS ts, bot, category, hostname, path, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where}
      GROUP BY bot, category, hostname, path ORDER BY ts DESC LIMIT 30`).bind(...params),
    analyticsDb.prepare(`SELECT ${bucket} AS bucket, bot, category, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where} GROUP BY bucket, bot, category ORDER BY bucket`).bind(...params),
    analyticsDb.prepare(`SELECT hostname, path, bot, category, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where} GROUP BY hostname, path, bot, category ORDER BY requests DESC LIMIT 1000`).bind(...params),
    analyticsDb.prepare(`SELECT ${bucket} AS bucket, path, SUM(requests) AS requests FROM analytics_bot_hits WHERE ${where}
      AND path IN (SELECT path FROM analytics_bot_hits WHERE ${where} GROUP BY path ORDER BY SUM(requests) DESC, path LIMIT 100)
      GROUP BY bucket, path ORDER BY bucket`).bind(...params, ...params),
  ]);
  const labels = bucketLabels(range, offset);
  return c.json({ range, labels, pageTraffic: pageTraffic.results, traffic: traffic.results, pageBots: pageBots.results,
    total: total.results[0], bots: bots.results, pages: pages.results, recent: recent.results });
}

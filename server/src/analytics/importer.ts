import type { Context } from 'hono';
import { analyticsDb as db } from './database';
import type { AppEnv } from './env';
import type { GeneratedBatch } from './lib/importDatafast';

export async function handleImportBatch(c: Context<AppEnv>) {
  const site = c.get('site');
  const batch = await c.req.json<GeneratedBatch>().catch(() => null);
  if (!batch || ![batch.events, batch.visitors, batch.sessions, batch.payments].every(Array.isArray)) {
    return c.json({ error: 'Invalid analytics import.' }, 400);
  }
  const { visitors, sessions, events, payments, earliestTs } = batch;
  const valid = Number.isSafeInteger(earliestTs) && earliestTs > 0
    && visitors.every(v => v?.id?.startsWith('v_df_'))
    && sessions.every(s => s?.id?.startsWith('s_df_') && s.visitor_id?.startsWith('v_df_'))
    && events.every(e => e?.session_id?.startsWith('s_df_') && e.visitor_id?.startsWith('v_df_'))
    && payments.every(p => p?.id && /^[A-Z]{3}$/.test(p.currency));
  if (!valid) return c.json({ error: 'Check the visitor, session and payment data in this import.' }, 400);

  await db.batch([
    db.prepare(`INSERT INTO analytics_visitors (site_id, id, first_seen, name, email)
      SELECT ?, id, first_seen, name, email FROM jsonb_populate_recordset(NULL::analytics_visitors, ?::jsonb)
      ON CONFLICT DO NOTHING`).bind(site.id, JSON.stringify(visitors)),
    db.prepare(`WITH added AS (
      INSERT INTO analytics_sessions (site_id, id, visitor_id, started_at, last_seen_at, duration, pageviews, goals,
        hostname, entry_page, exit_page, referrer, referrer_domain, source, channel, country, city, browser, os, device)
      SELECT ?, id, visitor_id, started_at, last_seen_at, duration, pageviews, goals,
        hostname, entry_page, exit_page, referrer, referrer_domain, source, channel, country, city, browser, os, device
      FROM jsonb_populate_recordset(NULL::analytics_sessions, ?::jsonb)
      ON CONFLICT DO NOTHING RETURNING id, visitor_id
    )
    INSERT INTO analytics_events (site_id, session_id, visitor_id, ts, type, name, path)
      SELECT ?, e.session_id, e.visitor_id, e.ts, e.type, e.name, e.path
      FROM jsonb_populate_recordset(NULL::analytics_events, ?::jsonb) e
      JOIN added ON added.id = e.session_id AND added.visitor_id = e.visitor_id`)
      .bind(site.id, JSON.stringify(sessions), site.id, JSON.stringify(events)),
    db.prepare(`INSERT INTO analytics_payments (site_id, id, provider, ts, amount, kind, currency, visitor_id, session_id, customer_id, email, name)
      SELECT ?, 'pay_df_' || id, 'datafast', ts, amount, kind, currency, visitor_id, session_id, customer_id, email, name
      FROM jsonb_populate_recordset(NULL::analytics_payments, ?::jsonb)
      ON CONFLICT DO NOTHING`).bind(site.id, JSON.stringify(payments)),
    db.prepare('UPDATE analytics_sites SET created_at = LEAST(created_at, ?) WHERE id = ?').bind(earliestTs, site.id),
  ]);
  return c.json({ ok:true });
}

export async function handleClearDatafastImport(c: Context<AppEnv>) {
  const {id} = c.get('site');
  await db.batch([
    db.prepare("DELETE FROM analytics_events WHERE site_id = ? AND starts_with(session_id, 's_df_')").bind(id),
    db.prepare("DELETE FROM analytics_payments WHERE site_id = ? AND provider = 'datafast'").bind(id),
    db.prepare("DELETE FROM analytics_sessions WHERE site_id = ? AND starts_with(id, 's_df_')").bind(id),
    db.prepare("DELETE FROM analytics_visitors WHERE site_id = ? AND starts_with(id, 'v_df_')").bind(id),
  ]);
  return c.json({ ok:true });
}

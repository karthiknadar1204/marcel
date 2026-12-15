import { enqueuePayment } from './push';
import { type AnalyticsDatabase, type Statement, analyticsDb } from './database';
import { sha256Hex } from './lib/crypto';
import type { Context } from 'hono';
import { webhookSite, type AppEnv, type Site } from './env';
import { verifyStandardWebhook, verifyStripeWebhook } from './lib/crypto';
import { currencyDecimals } from './lib/currency';
import { convertForeignPayments, toSiteMoney } from './fx';

export { currencyDecimals };

interface PaymentInput {
  id: string;
  provider: string;
  ts: number;
  amount: number; // minor units; negative for refunds
  kind: 'payment' | 'refund';
  currency: string;
  visitorId?: string | null;
  sessionId?: string | null;
  customerId?: string | null;
  email?: string | null;
  name?: string | null;
  subscriptionId?: string | null;
  checkoutId?: string | null;
  productId?: string | null;
  renewal?: boolean;
  settled?: boolean;
}

export type MatchedBy = 'metadata' | 'return_page' | 'customer' | 'email' | 'timing';

export function creditedSessionSql(site = '?', visitor = '?', before = '?') {
  return `SELECT id FROM analytics_sessions WHERE site_id = ${site} AND visitor_id = ${visitor} AND started_at <= ${before}
          ORDER BY (channel != 'Direct') DESC, started_at DESC LIMIT 1`;
}

async function attribute(db: AnalyticsDatabase, site: Site, p: PaymentInput) {
  let visitorId = p.visitorId ?? null;
  let matchedBy: MatchedBy | null = visitorId ? 'metadata' : null;
  let renewal = !!p.renewal;

  if (!visitorId) {
    const claim = await db
      .prepare('SELECT visitor_id FROM analytics_payment_claims WHERE site_id = ? AND payment_id IN (?, ?, ?) ORDER BY ts LIMIT 1')
      .bind(site.id, p.id, p.subscriptionId ?? p.id, p.checkoutId ?? p.id)
      .first<{ visitor_id: string }>();
    if (claim) [visitorId, matchedBy] = [claim.visitor_id, 'return_page'];
  }

  if (p.customerId || p.email) {
    const prev = await db
      .prepare(
        `SELECT visitor_id FROM analytics_payments WHERE site_id = ? AND kind = 'payment' AND visitor_id IS NOT NULL AND id != ?
           AND ((customer_id IS NOT NULL AND customer_id = ?) OR (email IS NOT NULL AND email = ?))
         ORDER BY ts ASC LIMIT 1`,
      )
      .bind(site.id, p.id, p.customerId ?? null, p.email ?? null)
      .first<{ visitor_id: string }>();
    if (prev) {
      if (!visitorId) [visitorId, matchedBy] = [prev.visitor_id, 'customer'];
      if (p.kind === 'payment') renewal = true;
    }
  }
  if (!visitorId && p.email) {
    const v = await db
      .prepare('SELECT id FROM analytics_visitors WHERE site_id = ? AND email = ? ORDER BY first_seen DESC LIMIT 1')
      .bind(site.id, p.email)
      .first<{ id: string }>();
    if (v) [visitorId, matchedBy] = [v.id, 'email'];
  }
  let reason: string | null = null;
  if (!visitorId && p.kind === 'payment' && !renewal && p.provider !== 'polar') {
    const t = await matchByTiming(db, site, p);
    if (t.visitorId) [visitorId, matchedBy] = [t.visitorId, 'timing'];
    reason = t.reason;
  }

  let sessionId: string | null = null;
  if (visitorId) {
    const s = await db.prepare(creditedSessionSql()).bind(site.id, visitorId, p.ts + 60_000).first<{ id: string }>();
    sessionId = s?.id ?? p.sessionId ?? null;
  }
  return { visitorId, sessionId, renewal, matchedBy, reason };
}

const TIMING_WINDOW_MS = 3 * 3_600_000;
const MIN = 60_000;

async function matchByTiming(db: AnalyticsDatabase, site: Site, p: PaymentInput): Promise<{ visitorId: string | null; reason: string }> {
  const clicks = await db
    .prepare(
      `SELECT e.visitor_id, MAX(e.ts) AS last_click FROM analytics_events e
       WHERE e.site_id = ? AND e.ts BETWEEN ? AND ?
         AND ((e.type = 'outbound' AND (e.name LIKE '%dodopayments.com%' OR e.name LIKE '%buy.stripe.com%' OR e.name LIKE '%checkout.stripe.com%'
                                        OR e.name LIKE '%rzp.io%' OR e.name LIKE '%razorpay.com%' OR e.name LIKE '%razorpay.me%'))
              OR (e.type = 'goal' AND (e.name LIKE '%checkout%' OR e.name LIKE '%buy%' OR e.name LIKE '%purchase%')))
         AND NOT EXISTS (SELECT 1 FROM analytics_payments o WHERE o.site_id = e.site_id AND o.visitor_id = e.visitor_id
                         AND o.kind = 'payment' AND o.id != ? AND o.ts BETWEEN ? AND ?)
       GROUP BY e.visitor_id ORDER BY last_click DESC LIMIT 50`,
    )
    .bind(site.id, p.ts - TIMING_WINDOW_MS, p.ts + 2 * MIN, p.id, p.ts - TIMING_WINDOW_MS, p.ts + TIMING_WINDOW_MS)
    .all<{ visitor_id: string; last_click: number }>();
  const cands = clicks.results;
  if (!cands.length) return { visitorId: null, reason: 'No one clicked a checkout link in the 3 hours before this payment (was the script installed yet?)' };
  if (cands.length === 1) return { visitorId: cands[0].visitor_id, reason: 'Only checkout click before the payment' };

  const placeholders = cands.map(() => '?').join(',');
  const views = await db
    .prepare(
      `SELECT visitor_id, ts FROM analytics_events
       WHERE site_id = ? AND type = 'pageview' AND ts BETWEEN ? AND ? AND visitor_id IN (${placeholders})
       LIMIT 1000`,
    )
    .bind(site.id, p.ts - MIN, p.ts + 30 * MIN, ...cands.map((c) => c.visitor_id))
    .all<{ visitor_id: string; ts: number }>();
  const lastClick = new Map(cands.map((c) => [c.visitor_id, c.last_click]));
  const returned = [...new Set(views.results.filter((v) => v.ts > (lastClick.get(v.visitor_id) ?? Infinity)).map((v) => v.visitor_id))];
  if (returned.length === 1) return { visitorId: returned[0], reason: 'Came back to the site right after paying' };

  const recent = cands.filter((c) => c.last_click >= p.ts - 30 * MIN && c.last_click <= p.ts + MIN);
  if (recent.length === 1) return { visitorId: recent[0].visitor_id, reason: 'Only checkout click in the 30 minutes before the payment' };

  return {
    visitorId: null,
    reason: `${cands.length} people clicked checkout before this payment${returned.length > 1 ? ` and ${returned.length} came back right after` : ''}; too close to call`,
  };
}

export async function recordPayment(db: AnalyticsDatabase, site: Site, p: PaymentInput, ...related: Statement[]) {
  const { visitorId, sessionId, renewal, matchedBy } = await attribute(db, site, p);
  const money = await toSiteMoney(db, site, p.amount, p.currency, p.ts);
  const better = `(analytics_payments.visitor_id IS NULL OR excluded.matched_by = 'metadata')`;
  const settlement = p.settled ? `ts = excluded.ts, amount = excluded.amount, currency = excluded.currency,
           original_amount = excluded.original_amount, original_currency = excluded.original_currency,` : '';
  const stmts = [
    db
      .prepare(
        enqueuePayment(`INSERT INTO analytics_payments (id, site_id, provider, ts, amount, kind, currency, visitor_id, session_id, customer_id, email, name, renewal, matched_by, subscription_id, checkout_id, product_id, original_amount, original_currency)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (site_id, id) DO UPDATE SET
           ${settlement}
           visitor_id = CASE WHEN ${better} THEN COALESCE(excluded.visitor_id, analytics_payments.visitor_id) ELSE analytics_payments.visitor_id END,
           session_id = CASE WHEN ${better} THEN COALESCE(excluded.session_id, analytics_payments.session_id) ELSE analytics_payments.session_id END,
           matched_by = CASE WHEN ${better} THEN COALESCE(excluded.matched_by, analytics_payments.matched_by) ELSE analytics_payments.matched_by END,
           checkout_id = COALESCE(analytics_payments.checkout_id, excluded.checkout_id)
         WHERE analytics_payments.site_id = excluded.site_id`),
      )
      .bind(
        p.id,
        site.id,
        p.provider,
        p.ts,
        money.amount,
        p.kind,
        money.currency,
        visitorId,
        sessionId,
        p.customerId ?? null,
        p.email ?? null,
        p.name ?? null,
        renewal ? 1 : 0,
        matchedBy,
        p.subscriptionId ?? null,
        p.checkoutId ?? null,
        p.productId ?? null,
        money.originalAmount,
        money.originalCurrency,
      ),
  ];
  if (visitorId && p.kind === 'payment' && (p.email || p.name)) {
    stmts.push(
      db.prepare('INSERT INTO analytics_visitors (site_id, id, first_seen) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM analytics_payments WHERE id = ? AND site_id = ?) ON CONFLICT DO NOTHING')
        .bind(site.id, visitorId, p.ts, p.id, site.id),
      db
        .prepare(`UPDATE analytics_visitors SET email = COALESCE(email, ?), name = COALESCE(name, ?) WHERE site_id = ? AND id = ?
                  AND EXISTS (SELECT 1 FROM analytics_payments WHERE id = ? AND site_id = ?)`)
        .bind(p.email ?? null, p.name ?? null, site.id, visitorId, p.id, site.id),
    );
  }
  await db.batch(stmts.concat(related));
  return { visitorId, sessionId };
}

export type OriginalPayment = { amount: number; currency: string; original_amount: number | null; original_currency: string | null };

export async function refundMoney(db: AnalyticsDatabase, site: Site, original: OriginalPayment, amount: number, currency: string | null, ts: number) {
  const cur = (currency ?? original.original_currency ?? original.currency).toUpperCase();
  if (!amount) return { amount: original.amount, currency: original.currency, originalAmount: original.original_amount, originalCurrency: original.original_currency };
  if (original.original_currency && original.original_amount && cur === original.original_currency) {
    return {
      amount: Math.round((original.amount * amount) / original.original_amount),
      currency: original.currency,
      originalAmount: amount,
      originalCurrency: cur,
    };
  }
  return toSiteMoney(db, site, amount, cur, ts);
}

export async function rematchPayments(db: AnalyticsDatabase, site: Site) {
  await convertForeignPayments(db, site);
  const rows = await db
    .prepare("SELECT * FROM analytics_payments WHERE site_id = ? AND kind = 'payment' AND visitor_id IS NULL ORDER BY ts LIMIT 500")
    .bind(site.id)
    .all<{ id: string; ts: number; amount: number; currency: string; customer_id: string | null; email: string | null;
      name: string | null; provider: string; subscription_id: string | null; checkout_id: string | null; renewal: number }>();
  let matched = 0;
  const details: { id: string; name: string | null; matched: boolean; reason: string | null }[] = [];
  for (const r of rows.results) {
    const a = await attribute(db, site, {
      id: r.id,
      provider: r.provider,
      ts: r.ts,
      amount: r.amount,
      kind: 'payment',
      currency: r.currency,
      customerId: r.customer_id,
      email: r.email,
      name: r.name,
      subscriptionId: r.subscription_id,
      checkoutId: r.checkout_id,
      renewal: !!r.renewal,
    });
    details.push({ id: r.id, name: r.name, matched: !!a.visitorId, reason: a.reason });
    if (!a.visitorId) continue;
    matched++;
    const statements = [
      db
        .prepare('UPDATE analytics_payments SET visitor_id = ?, session_id = ?, matched_by = ?, renewal = ? WHERE site_id = ? AND id = ?')
        .bind(a.visitorId, a.sessionId, a.matchedBy, a.renewal ? 1 : 0, site.id, r.id),
      db.prepare('INSERT INTO analytics_visitors (site_id, id, first_seen) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(site.id, a.visitorId, r.ts),
      db
        .prepare('UPDATE analytics_visitors SET email = COALESCE(email, ?), name = COALESCE(name, ?) WHERE site_id = ? AND id = ?')
        .bind(r.email, r.name, site.id, a.visitorId),
    ];
    if (r.provider === 'polar') {
      statements.push(db.prepare(`UPDATE analytics_payments SET visitor_id = ?, session_id = ?, matched_by = ? WHERE site_id = ?
        AND id IN (SELECT order_id || ':refund:' || amount FROM analytics_polar_refunds WHERE site_id = ? AND order_id = ?)`)
        .bind(a.visitorId, a.sessionId, a.matchedBy, site.id, site.id, r.id));
    }
    await db.batch(statements);
  }
  return { checked: rows.results.length, matched, details };
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

function pickMeta(meta: Record<string, unknown> | undefined, keys: string[]): string | null {
  if (!meta) return null;
  for (const k of keys) if (str(meta[k])) return meta[k] as string;
  return null;
}

const DODO_PRODUCT = /dodopayments\.com\/buy\/(pdt_[\w-]+)/;

export function dodoProductOfLink(url: string): string | null {
  return DODO_PRODUCT.exec(url)?.[1] ?? null;
}

async function ownsDodoPayment(db: AnalyticsDatabase, site: Site, products: string[], visitorId: string | null) {
  const manual = (site.dodo_product_ids ?? '').split(',').filter(Boolean);
  if (manual.length) return { owned: products.some((id) => manual.includes(id)), learn: false };

  if (visitorId) {
    const r = await db.prepare('SELECT site_id FROM analytics_visitors WHERE id = ? AND site_id IN (SELECT id FROM analytics_sites WHERE owner_id = ?) LIMIT 10').bind(visitorId, site.owner_id).all<{ site_id: string }>();
    const sites = r.results.map((x) => x.site_id);
    if (sites.includes(site.id)) return { owned: true, learn: true };
    if (sites.length) return { owned: false, learn: false };
  }
  if (products.length) {
    const r = await db
      .prepare(
        `SELECT dp.site_id FROM analytics_dodo_products dp JOIN analytics_sites s ON s.id = dp.site_id
         WHERE dp.product_id IN (${products.map(() => '?').join(',')}) AND s.owner_id IS NOT DISTINCT FROM ?`,
      )
      .bind(...products, site.owner_id ?? null)
      .all<{ site_id: string }>();
    const sites = r.results.map((x) => x.site_id);
    if (sites.includes(site.id)) return { owned: true, learn: false };
    if (sites.length) return { owned: false, learn: false };
  }
  const other = await db
    .prepare('SELECT 1 FROM analytics_sites WHERE id != ? AND dodo_webhook_secret IS NOT NULL AND owner_id IS NOT DISTINCT FROM ? LIMIT 1')
    .bind(site.id, site.owner_id ?? null)
    .first();
  return { owned: other ? null : true, learn: !other };
}

export async function learnDodoProducts(db: AnalyticsDatabase, site: Site, products: string[], paymentId: string | null = null) {
  if (paymentId) {
    const row = await db
      .prepare('SELECT product_id FROM analytics_pending_payments WHERE site_id = ? AND payment_id = ?')
      .bind(site.id, paymentId)
      .first<{ product_id: string | null }>();
    if (!row && !products.length) return;
    if (row?.product_id) products = [...products, row.product_id];
  }
  if (!products.length && !paymentId) return;
  const ph = products.map(() => '?').join(',') || "''";
  const pending = await db
    .prepare(`SELECT payload FROM analytics_pending_payments WHERE site_id = ? AND (product_id IN (${ph}) OR payment_id = ?)`)
    .bind(site.id, ...products, paymentId ?? '')
    .all<{ payload: string }>();
  await db.batch([
    ...products.map((id) => db.prepare('INSERT INTO analytics_dodo_products (product_id, site_id) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(id, site.id)),
    db
      .prepare(
        `DELETE FROM analytics_pending_payments WHERE site_id = ? AND payment_id IN
           (SELECT payment_id FROM analytics_pending_payments WHERE site_id = ? AND (product_id IN (${ph}) OR payment_id = ?))`,
      )
      .bind(site.id, site.id, ...products, paymentId ?? ''),
  ]);
  for (const row of pending.results) await recordPayment(db, site, JSON.parse(row.payload) as PaymentInput);
}

export async function handleDodoWebhook(c: Context<AppEnv>) {
  const site = await webhookSite(analyticsDb, c.req.param('siteId')!, 'dodo');
  if (!site) return c.json({ error: 'unknown site' }, 404);
  if (!site.dodo_webhook_secret) return c.json({ error: 'webhook secret not configured for this site' }, 400);

  const body = await c.req.text();
  const ok = await verifyStandardWebhook(
    site.dodo_webhook_secret,
    {
      id: c.req.header('webhook-id') ?? null,
      timestamp: c.req.header('webhook-timestamp') ?? null,
      signature: c.req.header('webhook-signature') ?? null,
    },
    body,
  );
  if (!ok) return c.json({ error: 'invalid signature' }, 401);

  const event = JSON.parse(body) as { type: string; timestamp?: string; data: Record<string, any> };
  const data = event.data ?? {};
  const customer = (data.customer ?? {}) as Record<string, unknown>;
  const meta = { ...(customer.metadata as object), ...(data.metadata as object) } as Record<string, unknown>;
  const ts = Date.parse(data.created_at ?? event.timestamp ?? '') || Date.now();

  const products: string[] = Array.isArray(data.product_cart) ? data.product_cart.map((p: any) => p?.product_id).filter(Boolean) : [];

  if (event.type === 'payment.succeeded') {
    let amount = Number(data.total_amount) || 0;
    let currency = String(data.currency ?? site.currency);
    if (currency.toUpperCase() !== site.currency && str(data.settlement_currency)?.toUpperCase() === site.currency) {
      amount = Number(data.settlement_amount) || amount;
      currency = data.settlement_currency;
    }
    const payment: PaymentInput = {
      id: String(data.payment_id),
      provider: 'dodo',
      ts,
      amount,
      kind: 'payment',
      currency,
      visitorId: pickMeta(meta, ['ml_visitor_id', 'visitor_id', 'minilytics_visitor_id']),
      sessionId: pickMeta(meta, ['ml_session_id', 'session_id', 'minilytics_session_id']),
      customerId: str(customer.customer_id) ?? str(data.customer_id),
      email: str(customer.email)?.toLowerCase() ?? null,
      name: str(customer.name),
      subscriptionId: str(data.subscription_id) ?? (Array.isArray(data.subscription_ids) ? str(data.subscription_ids[0]) : null),
      productId: products[0] ?? null,
    };
    const { owned, learn } = await ownsDodoPayment(analyticsDb, site, products, payment.visitorId ?? null);
    if (owned === false) return c.json({ ok: true, ignored: 'another site\'s product' });
    if (owned === null) {
      await analyticsDb.prepare('INSERT INTO analytics_pending_payments (site_id, payment_id, product_id, ts, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
        .bind(site.id, payment.id, payment.productId, ts, JSON.stringify(payment))
        .run();
      return c.json({ ok: true, pending: 'unknown product' });
    }
    await recordPayment(analyticsDb, site, payment);
    if (learn) await learnDodoProducts(analyticsDb, site, products);
  } else if (event.type === 'refund.succeeded') {
    const original = await analyticsDb.prepare('SELECT * FROM analytics_payments WHERE id = ? AND site_id = ?')
      .bind(String(data.payment_id), site.id)
      .first<{ visitor_id: string | null; session_id: string | null } & OriginalPayment>();
    if (!original) {
      await analyticsDb.prepare('DELETE FROM analytics_pending_payments WHERE site_id = ? AND payment_id = ?').bind(site.id, String(data.payment_id)).run();
      return c.json({ ok: true, ignored: 'unknown payment' });
    }
    const m = await refundMoney(analyticsDb, site, original, Math.abs(Number(data.amount) || 0), str(data.currency), ts);
    await analyticsDb.prepare(
      enqueuePayment(`INSERT INTO analytics_payments (id, site_id, provider, ts, amount, kind, currency, visitor_id, session_id, customer_id, email, name, original_amount, original_currency)
       VALUES (?, ?, 'dodo', ?, ?, 'refund', ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`),
    )
      .bind(
        String(data.refund_id ?? `refund_${data.payment_id}`),
        site.id,
        ts,
        -Math.abs(m.amount),
        m.currency,
        original.visitor_id ?? null,
        original.session_id ?? null,
        str(customer.customer_id),
        str(customer.email)?.toLowerCase() ?? null,
        str(customer.name),
        m.originalAmount == null ? null : -Math.abs(m.originalAmount),
        m.originalCurrency,
      )
      .run();
  }
  return c.json({ ok: true });
}

export async function stripePaymentIsElsewhere(
  db: AnalyticsDatabase,
  site: Site,
  p: { taggedSite?: string | null; visitorId?: string | null; customerId?: string | null },
  provider: 'stripe' | 'razorpay' = 'stripe',
): Promise<boolean> {
  if (p.taggedSite) return p.taggedSite !== site.id;
  if (p.visitorId) {
    const r = await db.prepare('SELECT site_id FROM analytics_visitors WHERE id = ? AND site_id IN (SELECT id FROM analytics_sites WHERE owner_id = ?) LIMIT 20').bind(p.visitorId, site.owner_id).all<{ site_id: string }>();
    const sites = r.results.map((x) => x.site_id);
    if (sites.length) return !sites.includes(site.id);
  }
  if (p.customerId) {
    const r = await db
      .prepare(`SELECT DISTINCT site_id FROM analytics_payments WHERE provider = '${provider}' AND customer_id = ? AND site_id IN (SELECT id FROM analytics_sites WHERE owner_id = ?) LIMIT 20`)
      .bind(p.customerId, site.owner_id)
      .all<{ site_id: string }>();
    const sites = r.results.map((x) => x.site_id);
    if (sites.length) return !sites.includes(site.id);
  }
  return false;
}

export async function handleStripeWebhook(c: Context<AppEnv>) {
  const site = await webhookSite(analyticsDb, c.req.param('siteId')!, 'stripe');
  if (!site) return c.json({ error: 'unknown site' }, 404);
  if (!site.stripe_webhook_secret) return c.json({ error: 'webhook secret not configured for this site' }, 400);

  const body = await c.req.text();
  if (!(await verifyStripeWebhook(site.stripe_webhook_secret, c.req.header('stripe-signature') ?? null, body))) {
    return c.json({ error: 'invalid signature' }, 401);
  }

  const event = JSON.parse(body) as { type: string; data: { object: Record<string, any> } };
  const o = event.data?.object ?? {};
  const ts = (Number(o.created) || Date.now() / 1000) * 1000;
  const subscriptionId = str(o.subscription) ?? str(o.parent?.subscription_details?.subscription);

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    if (o.payment_status !== 'paid') return c.json({ ok: true, ignored: 'not paid yet' });
    const ref = /^ml_([\w-]+?)__([\w-]+)$/.exec(o.client_reference_id ?? '');
    const visitorId = pickMeta(o.metadata, ['ml_visitor_id', 'visitor_id']) ?? ref?.[1];
    const elsewhere = await stripePaymentIsElsewhere(analyticsDb, site, {
      taggedSite: pickMeta(o.metadata, ['ml_site_id']),
      visitorId,
      customerId: str(o.customer),
    });
    if (elsewhere) return c.json({ ok: true, ignored: 'not this site\'s payment' });
    await recordPayment(analyticsDb, site, {
      id: (o.mode === 'subscription' ? str(o.invoice) : str(o.payment_intent)) ?? String(o.id),
      provider: 'stripe',
      ts,
      amount: Number(o.amount_total) || 0,
      kind: 'payment',
      currency: String(o.currency ?? site.currency),
      visitorId,
      sessionId: pickMeta(o.metadata, ['ml_session_id', 'session_id']) ?? ref?.[2],
      customerId: str(o.customer),
      email: str(o.customer_details?.email)?.toLowerCase() ?? null,
      name: str(o.customer_details?.name),
      subscriptionId,
      checkoutId: str(o.id),
    });
  } else if (event.type === 'invoice.paid') {
    if (!String(o.billing_reason).startsWith('subscription') || !(Number(o.amount_paid) > 0)) {
      return c.json({ ok: true, ignored: 'not a subscription payment' });
    }
    const meta = { ...(o.parent?.subscription_details?.metadata as object), ...(o.subscription_details?.metadata as object), ...(o.metadata as object) };
    const visitorId = pickMeta(meta, ['ml_visitor_id', 'visitor_id']);
    if (await stripePaymentIsElsewhere(analyticsDb, site, { taggedSite: pickMeta(meta, ['ml_site_id']), visitorId, customerId: str(o.customer) })) {
      return c.json({ ok: true, ignored: 'not this site\'s payment' });
    }
    await recordPayment(analyticsDb, site, {
      id: String(o.id),
      provider: 'stripe',
      ts: (Number(o.status_transitions?.paid_at) || Number(o.created) || Date.now() / 1000) * 1000,
      amount: Number(o.amount_paid),
      kind: 'payment',
      currency: String(o.currency ?? site.currency),
      visitorId,
      sessionId: pickMeta(meta, ['ml_session_id', 'session_id']),
      customerId: str(o.customer),
      email: str(o.customer_email)?.toLowerCase() ?? null,
      name: str(o.customer_name),
      subscriptionId,
      renewal: o.billing_reason === 'subscription_cycle',
    });
  } else if (event.type === 'charge.refunded') {
    const original =
      (await analyticsDb.prepare('SELECT * FROM analytics_payments WHERE site_id = ? AND id IN (?, ?)')
        .bind(site.id, str(o.payment_intent) ?? '', str(o.invoice) ?? '')
        .first<{ id: string; visitor_id: string | null; session_id: string | null } & OriginalPayment>()) ??
      (await analyticsDb.prepare("SELECT * FROM analytics_payments WHERE site_id = ? AND customer_id = ? AND kind = 'payment' ORDER BY ts DESC LIMIT 1")
        .bind(site.id, str(o.customer) ?? '')
        .first<{ id: string; visitor_id: string | null; session_id: string | null } & OriginalPayment>());
    if (!original) return c.json({ ok: true, ignored: 'unknown payment' });
    const m = await refundMoney(analyticsDb, site, original, Math.abs(Number(o.amount_refunded) || 0), str(o.currency), Date.now());
    await analyticsDb.prepare(
      enqueuePayment(`INSERT INTO analytics_payments (id, site_id, provider, ts, amount, kind, currency, visitor_id, session_id, customer_id, email, name, original_amount, original_currency)
       VALUES (?, ?, 'stripe', ?, ?, 'refund', ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (site_id, id) DO UPDATE SET amount=excluded.amount, original_amount=excluded.original_amount`),
    )
      .bind(
        `${o.id}:refund`,
        site.id,
        Date.now(),
        -Math.abs(m.amount),
        m.currency,
        original.visitor_id,
        original.session_id,
        str(o.customer),
        str(o.billing_details?.email)?.toLowerCase() ?? null,
        str(o.billing_details?.name),
        m.originalAmount == null ? null : -Math.abs(m.originalAmount),
        m.originalCurrency,
      )
      .run();
  }
  return c.json({ ok: true });
}

async function siteFromApiKey(c: Context<AppEnv>): Promise<Site | null> {
  const key = c.req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key) return null;
  return analyticsDb.prepare('SELECT * FROM analytics_sites WHERE key_hash = ?').bind(await sha256Hex(key)).first<Site>();
}

export async function handlePaymentApi(c: Context<AppEnv>) {
  const site = await siteFromApiKey(c);
  if (!site) return c.json({ error: 'invalid api key' }, 401);
  const b = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!b || !str(b.transaction_id) || typeof b.amount !== 'number') {
    return c.json({ error: 'transaction_id (string) and amount (number, e.g. 29.99) are required' }, 400);
  }
  const currency = (str(b.currency) ?? site.currency).toUpperCase();
  const minor = Math.round((b.amount as number) * 10 ** currencyDecimals(currency));
  const refunded = b.refunded === true;
  const res = await recordPayment(analyticsDb, site, {
    id: `${site.id}:${b.transaction_id}${refunded ? ':refund' : ''}`,
    provider: 'api',
    ts: typeof b.timestamp === 'string' ? Date.parse(b.timestamp) || Date.now() : Date.now(),
    amount: refunded ? -Math.abs(minor) : minor,
    kind: refunded ? 'refund' : 'payment',
    currency,
    visitorId: str(b.visitor_id),
    sessionId: str(b.session_id),
    customerId: str(b.customer_id),
    email: str(b.email)?.toLowerCase() ?? null,
    name: str(b.name),
    renewal: b.renewal === true,
  });
  return c.json({ ok: true, attributed: !!res.sessionId, visitor_id: res.visitorId });
}

export async function handleGoalApi(c: Context<AppEnv>) {
  const site = await siteFromApiKey(c);
  if (!site) return c.json({ error: 'invalid api key' }, 401);
  const b = await c.req.json<Record<string, unknown>>().catch(() => null);
  const vid = str(b?.visitor_id);
  const name = str(b?.name)?.slice(0, 64);
  if (!vid || !name) return c.json({ error: 'visitor_id and name are required' }, 400);
  const s = await analyticsDb.prepare(
    'SELECT id, exit_page FROM analytics_sessions WHERE site_id = ? AND visitor_id = ? ORDER BY started_at DESC LIMIT 1',
  )
    .bind(site.id, vid)
    .first<{ id: string; exit_page: string }>();
  if (!s) return c.json({ error: 'visitor not found' }, 404);
  const now = Date.now();
  await analyticsDb.batch([
    analyticsDb.prepare('UPDATE analytics_sessions SET goals = goals + 1 WHERE site_id = ? AND id = ?').bind(site.id, s.id),
    analyticsDb.prepare(
      "INSERT INTO analytics_events (site_id, session_id, visitor_id, ts, type, name, path, props) VALUES (?, ?, ?, ?, 'goal', ?, ?, ?)",
    ).bind(site.id, s.id, vid, now, name, s.exit_page, b?.props ? JSON.stringify(b.props).slice(0, 1000) : null),
  ]);
  return c.json({ ok: true });
}

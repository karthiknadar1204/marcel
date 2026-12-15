import { enqueuePayment } from './push';
import { analyticsDb } from './database';
import type { Context } from 'hono';
import { razorpayPaymentId } from './lib/razorpay';
import { webhookSite, type AppEnv, type Site } from './env';
import { verifyRazorpaySignature } from './lib/crypto';
import { recordPayment, refundMoney, stripePaymentIsElsewhere, type OriginalPayment } from './payments';

type Entity = Record<string, unknown>;
type PaymentInput = Parameters<typeof recordPayment>[2];

const PAYMENT_EVENTS = new Set(['payment.captured', 'order.paid', 'payment_link.paid', 'subscription.charged']);

const PLACEHOLDER_EMAILS = new Set(['void@razorpay.com']);

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const object = (v: unknown): Entity | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Entity) : null);
const entity = (payload: Entity | null, key: string) => object(object(payload?.[key])?.entity);
const trackingId = (v: unknown) => (typeof v === 'string' && /^[\w-]{8,64}$/.test(v) ? v : null);
const ms = (seconds: unknown) => (typeof seconds === 'number' && seconds > 0 ? seconds * 1000 : null);
const minor = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const currency = (v: unknown) => {
  const c = text(v)?.toUpperCase();
  return c && /^[A-Z]{3}$/.test(c) ? c : null;
};
const notesOf = (e: Entity | null) => object(e?.notes) ?? {};
const pick = (notes: Entity, keys: string[]) => {
  for (const k of keys) if (text(notes[k])) return text(notes[k]);
  return null;
};

export type RazorpayEvent =
  | {
      type: 'payment';
      payment: PaymentInput;

      filterIds: string[];

      siteTag: string | null;
    }
  | { type: 'refund'; id: string; paymentId: string; amount: number; currency: string | null; ts: number };

export function parseRazorpayEvent(event: Entity | null, now = Date.now()): RazorpayEvent | null {
  const payload = object(event?.payload);

  if (event?.event === 'refund.processed') {
    const r = entity(payload, 'refund');
    const id = text(r?.id);
    const paymentId = text(r?.payment_id);
    if (!r || !id || !paymentId) return null;
    return {
      type: 'refund',
      id: razorpayPaymentId(id),
      paymentId: razorpayPaymentId(paymentId),
      amount: minor(r.amount) ?? 0,
      currency: currency(r.currency),
      ts: ms(r.created_at) ?? ms(event.created_at) ?? now,
    };
  }

  if (typeof event?.event !== 'string' || !PAYMENT_EVENTS.has(event.event)) return null;
  const pay = entity(payload, 'payment');
  const id = text(pay?.id);
  const amount = minor(pay?.amount);
  const cur = currency(pay?.currency);
  if (!pay || !id || !amount || !cur || (pay.status != null && pay.status !== 'captured')) return null;
  const order = entity(payload, 'order');
  const link = entity(payload, 'payment_link');
  const sub = entity(payload, 'subscription');
  const linkCustomer = object(link?.customer);

  const notes = { ...notesOf(order), ...notesOf(link), ...notesOf(sub), ...notesOf(pay) };
  const email = (text(pay.email) ?? text(linkCustomer?.email))?.slice(0, 320).toLowerCase() ?? null;

  return {
    type: 'payment',
    payment: {
      id: razorpayPaymentId(id),
      provider: 'razorpay',
      ts: ms(pay.created_at) ?? ms(event.created_at) ?? now,
      amount,
      currency: cur,
      kind: 'payment',
      visitorId: trackingId(pick(notes, ['ml_visitor_id', 'visitor_id'])),
      sessionId: trackingId(pick(notes, ['ml_session_id', 'session_id'])),
      customerId: text(pay.customer_id) ?? text(sub?.customer_id),
      email: email && !PLACEHOLDER_EMAILS.has(email) ? email : null,
      name: (text(linkCustomer?.name) ?? pick(notes, ['ml_name', 'name']))?.slice(0, 255) ?? null,
      subscriptionId: text(sub?.id),
      checkoutId: text(link?.id) ?? text(order?.id),
    },
    filterIds: [text(link?.id), text(sub?.plan_id)].filter((x): x is string => !!x),
    siteTag: pick(notes, ['ml_site_id']),
  };
}

export function razorpayFilteredOut(site: Pick<Site, 'razorpay_filter_ids'>, filterIds: string[]): boolean {
  const allowed = (site.razorpay_filter_ids ?? '').split(',').filter(Boolean);
  return allowed.length > 0 && !filterIds.some((id) => allowed.includes(id));
}

export async function handleRazorpayWebhook(c: Context<AppEnv>) {
  const site = await webhookSite(analyticsDb, c.req.param('siteId') ?? '', 'razorpay');
  if (!site) return c.json({ error: 'site not found' }, 404);
  if (!site.razorpay_webhook_secret) return c.json({ error: 'webhook secret not configured for this site' }, 400);

  const raw = await c.req.text();
  if (!(await verifyRazorpaySignature(site.razorpay_webhook_secret, c.req.header('x-razorpay-signature') ?? null, raw))) {
    return c.json({ error: 'invalid signature' }, 401);
  }
  let event: Entity | null;
  try {
    event = object(JSON.parse(raw));
  } catch {
    return c.json({ error: 'invalid webhook payload' }, 400);
  }

  const parsed = parseRazorpayEvent(event);
  if (!parsed) return c.json({ ok: true });
  const db = analyticsDb;

  if (parsed.type === 'refund') {
    const original = await db
      .prepare('SELECT * FROM analytics_payments WHERE id = ? AND site_id = ?')
      .bind(parsed.paymentId, site.id)
      .first<{ visitor_id: string | null; session_id: string | null; customer_id: string | null; email: string | null; name: string | null } & OriginalPayment>();
    if (!original) return c.json({ ok: true, ignored: 'unknown payment' });
    const m = await refundMoney(db, site, original, parsed.amount, parsed.currency, parsed.ts);
    await db
      .prepare(
        enqueuePayment(`INSERT INTO analytics_payments (id, site_id, provider, ts, amount, kind, currency, visitor_id, session_id, customer_id, email, name, matched_by, original_amount, original_currency)
         VALUES (?, ?, 'razorpay', ?, ?, 'refund', ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`),
      )
      .bind(
        parsed.id,
        site.id,
        parsed.ts,
        -Math.abs(m.amount),
        m.currency,
        original.visitor_id,
        original.session_id,
        original.customer_id,
        original.email,
        original.name,
        null,
        m.originalAmount == null ? null : -Math.abs(m.originalAmount),
        m.originalCurrency,
      )
      .run();
    return c.json({ ok: true });
  }

  const p = parsed.payment;
  if (razorpayFilteredOut(site, parsed.filterIds)) return c.json({ ok: true, ignored: 'not this site\'s payment link or plan' });
  if (await stripePaymentIsElsewhere(db, site, { taggedSite: parsed.siteTag, visitorId: p.visitorId, customerId: p.customerId }, 'razorpay')) {
    return c.json({ ok: true, ignored: 'not this site\'s payment' });
  }
  await recordPayment(db, site, p);
  return c.json({ ok: true });
}

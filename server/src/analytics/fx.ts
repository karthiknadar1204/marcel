import { type AnalyticsDatabase } from './database';
import type { Site } from './env';
import { currencyDecimals } from './lib/currency';

async function fetchRate(base: string, quote: string, day: string): Promise<number | null> {
  try {
    const r = await fetch(`https://api.frankfurter.dev/v1/${day}?from=${base}&to=${quote}`);
    if (r.ok) {
      const j = (await r.json()) as { rates?: Record<string, number> };
      const rate = j.rates?.[quote];
      if (rate && rate > 0) return rate;
    }
  } catch {
    /* try the fallback */
  }
  try {
    const r = await fetch(`https://open.er-api.com/v6/latest/${base}`);
    if (r.ok) {
      const j = (await r.json()) as { result?: string; rates?: Record<string, number> };
      const rate = j.result === 'success' ? j.rates?.[quote] : undefined;
      if (rate && rate > 0) return rate;
    }
  } catch {
    /* no rate */
  }
  return null;
}

export async function getRate(db: AnalyticsDatabase, base: string, quote: string, ts: number): Promise<number | null> {
  base = base.toUpperCase();
  quote = quote.toUpperCase();
  if (base === quote) return 1;
  const day = new Date(Math.min(ts, Date.now())).toISOString().slice(0, 10);
  const cached = await db
    .prepare('SELECT rate FROM analytics_fx_rates WHERE day = ? AND base = ? AND quote = ?')
    .bind(day, base, quote)
    .first<{ rate: number }>();
  if (cached) return cached.rate;
  const rate = await fetchRate(base, quote, day);
  if (rate) await db.prepare('INSERT INTO analytics_fx_rates (day, base, quote, rate) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(day, base, quote, rate).run();
  return rate;
}

export function convertMinor(amount: number, from: string, to: string, rate: number): number {
  const major = amount / 10 ** currencyDecimals(from);
  return Math.round(major * rate * 10 ** currencyDecimals(to));
}

export interface SiteMoney {
  amount: number;
  currency: string;
  originalAmount: number | null;
  originalCurrency: string | null;
}

export async function toSiteMoney(db: AnalyticsDatabase, site: Site, amount: number, currency: string, ts: number): Promise<SiteMoney> {
  const cur = currency.toUpperCase();
  const target = site.currency.toUpperCase();
  if (cur === target) return { amount, currency: cur, originalAmount: null, originalCurrency: null };
  const rate = await getRate(db, cur, target, ts);
  if (!rate) return { amount, currency: cur, originalAmount: null, originalCurrency: null };
  return { amount: convertMinor(amount, cur, target, rate), currency: target, originalAmount: amount, originalCurrency: cur };
}

export async function convertForeignPayments(db: AnalyticsDatabase, site: Site) {
  const rows = await db
    .prepare('SELECT id, ts, amount, currency, original_amount, original_currency FROM analytics_payments WHERE site_id = ? AND currency != ? LIMIT 200')
    .bind(site.id, site.currency.toUpperCase())
    .all<{ id: string; ts: number; amount: number; currency: string; original_amount: number | null; original_currency: string | null }>();
  let converted = 0;
  for (const r of rows.results) {
    const fromAmount = r.original_amount ?? r.amount;
    const fromCurrency = r.original_currency ?? r.currency;
    const m = await toSiteMoney(db, site, fromAmount, fromCurrency, r.ts);
    if (m.currency !== site.currency.toUpperCase()) continue;
    await db
      .prepare('UPDATE analytics_payments SET amount = ?, currency = ?, original_amount = ?, original_currency = ? WHERE site_id = ? AND id = ?')
      .bind(m.amount, m.currency, m.originalAmount, m.originalCurrency, site.id, r.id)
      .run();
    converted++;
  }
  return converted;
}

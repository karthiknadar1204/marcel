import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Favicon } from './Icons';
import { Section } from './SettingsSection';
import { Code, CopyField } from './Copy';
import { api, type Site } from '../lib/api';
import { fmtMoney } from '../lib/format';
import { POLAR_API_VERSION } from '../shared/polar';

function SecretField({ value, configured, onChange, onSave }: { value: string; configured: boolean; onChange: (v: string) => void; onSave: () => void }) {
  return (
    <div>
      <div className="flex gap-2">
        <Input aria-label="Webhook signing secret" className="font-mono" type="password" placeholder="whsec_..." value={value} onChange={(e) => onChange(e.target.value)} />
        <Button onClick={onSave}>Save</Button>
      </div>
      {configured && <p className="mt-1 text-xs text-emerald-600">Secret saved</p>}
    </div>
  );
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="space-y-5 text-sm">{children}</ol>;
}

function Step({ n, title, children }: { n: number; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs font-semibold text-stone-600">{n}</span>
      <div className="min-w-0 flex-1 space-y-2">
        <p>{title}</p>
        {children}
      </div>
    </li>
  );
}

type Provider = 'dodo' | 'stripe' | 'polar' | 'razorpay' | 'api';

interface RevenueProps {
  site: Site;
  origin: string;
  form: Partial<Site>;
  set: (patch: Partial<Site>) => void;
  save: (patch: Partial<Site>, msg?: string) => Promise<void>;
  onKeyRotated: (key: string) => void;
}

export function Revenue(props: RevenueProps) {
  const { site } = props;
  const [provider, setProvider] = useState<Provider>(() => {
    if (site.dodo_webhook_secret) return 'dodo';
    if (site.stripe_webhook_secret) return 'stripe';
    if (site.polar_webhook_secret) return 'polar';
    return site.razorpay_webhook_secret ? 'razorpay' : 'dodo';
  });
  const tabs: { id: Provider; label: string; icon: ReactNode; connected?: boolean }[] = [
    { id: 'dodo', label: 'Dodo Payments', icon: <Favicon domain="dodopayments.com" size={18} />, connected: !!site.dodo_webhook_secret },
    { id: 'stripe', label: 'Stripe', icon: <Favicon domain="stripe.com" size={18} />, connected: !!site.stripe_webhook_secret },
    { id: 'polar', label: 'Polar', icon: <Favicon domain="polar.sh" size={18} />, connected: !!site.polar_webhook_secret },
    { id: 'razorpay', label: 'Razorpay', icon: <Favicon domain="razorpay.com" size={18} />, connected: !!site.razorpay_webhook_secret },
    { id: 'api', label: 'Other / API', icon: <span className="font-mono text-xs text-stone-500">{'{ }'}</span> },
  ];
  return (
    <Section title="Connect payments (optional)" desc="Each payment is linked to the visitor who paid and the source that brought them.">
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {tabs.map((t) => (
          <Button
            variant="outline"
            aria-pressed={provider === t.id}
            key={t.id}
            onClick={() => setProvider(t.id)}
            className={`relative flex h-10 min-w-0 items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
              provider === t.id ? 'border-ink bg-stone-50 ring-1 ring-ink' : 'border-stone-200 text-stone-600 hover:bg-stone-50'
            }`}
          >
            {t.icon}
            <span className="truncate">{t.label}</span>
            {t.connected && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-500" title="Secret saved" />}
          </Button>
        ))}
      </div>
      {provider !== 'api' && site[`${provider}_webhook_secret`] && (
        <div className="mb-4 flex items-center justify-between gap-2 text-sm">
          <span>{site.verified?.[provider] ? 'Signed webhook received' : 'Waiting for a signed webhook'}</span>
          <button className="btn" onClick={() => props.save({[`${provider}_webhook_secret`]:''}, 'Disconnected')}>Disconnect</button>
        </div>
      )}
      {provider === 'dodo' && <DodoSetup {...props} />}
      {provider === 'stripe' && <StripeSetup {...props} />}
      {provider === 'polar' && <PolarSetup key={site.id} {...props} />}
      {provider === 'razorpay' && <RazorpaySetup {...props} />}
      {provider === 'api' && <ApiSetup {...props} />}
    </Section>
  );
}

function DodoSetup({ site, origin, form, set, save }: RevenueProps) {
  return (
    <>
      <Steps>
        <Step
          n={1}
          title={
            <>
              In Dodo → <b>Developer → Webhooks</b>, add this endpoint with <code>payment.succeeded</code> and <code>refund.succeeded</code>:
            </>
          }
        >
          <CopyField value={`${origin}/api/webhooks/dodo/${site.id}`} />
        </Step>
        <Step n={2} title="Paste its signing secret:">
          <SecretField
            value={form.dodo_webhook_secret ?? ''}
            configured={!!site.dodo_webhook_secret}
            onChange={(v) => set({ dodo_webhook_secret: v })}
            onSave={() => save({ dodo_webhook_secret: form.dodo_webhook_secret ?? '' }, 'Dodo settings saved')}
          />
        </Step>
        <Step n={3} title="Pass the visitor to your checkout. Payment links need nothing, the script tags them.">
          <Code label="checkout.ts">{`const jar = await cookies(); // next/headers

await dodo.checkoutSessions.create({
  return_url: 'https://${site.domain}/thanks',
  metadata: {
    ml_visitor_id: jar.get('ml_vid')?.value ?? '',
    ml_session_id: jar.get('ml_sid')?.value ?? '',
  },
});`}</Code>
        </Step>
      </Steps>
      <details className="mt-5 text-sm">
        <summary className="cursor-pointer font-medium text-stone-600">Selling other products from the same Dodo account?</summary>
        <p className="mt-2 text-stone-500">List this site’s product ids so only their payments count.</p>
        <div className="mt-2 flex gap-2">
          <input
            className="input font-mono"
            placeholder="pdt_abc123, pdt_def456"
            value={form.dodo_product_ids ?? ''}
            onChange={(e) => set({ dodo_product_ids: e.target.value })}
          />
          <button className="btn-dark" onClick={() => save({ dodo_product_ids: form.dodo_product_ids ?? '' }, 'Products saved')}>
            Save
          </button>
        </div>
      </details>
      <PendingDodoPayments site={site} />
      <ProviderFooter />
    </>
  );
}

const currencyDecimals = (c: string) => {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
};

interface PendingProduct {
  product_id: string | null;
  count: number;
  amount: number;
  currency: string | null;
}

function PendingDodoPayments({ site }: { site: Site }) {
  const [rows, setRows] = useState<PendingProduct[]>([]);
  const load = useCallback(() => api<PendingProduct[]>(`/api/sites/${site.id}/pending-payments`).then(setRows), [site.id]);
  useEffect(() => {
    load();
  }, [load]);
  if (!rows.length) return null;
  return (
    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
      <p className="font-medium text-amber-900">Payments waiting for a site</p>
      <p className="mt-1 text-amber-800">
        These came from a product none of your sites links to yet, so they aren’t counted anywhere. They’re placed automatically once a buyer
        comes from {site.name}. Know they’re {site.name}’s? Count them now.
      </p>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li key={r.product_id ?? ''} className="flex items-center justify-between gap-3">
            <span>
              <code>{r.product_id ?? 'unknown product'}</code> · {r.count} payment{r.count === 1 ? '' : 's'},{' '}
              {fmtMoney(r.amount, r.currency ?? site.currency, currencyDecimals(r.currency ?? site.currency))}
            </span>
            {r.product_id && (
              <button
                className="btn shrink-0"
                onClick={() => api(`/api/sites/${site.id}/pending-payments`, { method: 'POST', json: { product_id: r.product_id } }).then(load)}
              >
                Count for {site.name}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StripeSetup({ site, origin, form, set, save }: RevenueProps) {
  return (
    <>
      <Steps>
        <Step
          n={1}
          title={
            <>
              In Stripe → <b>Developers → Webhooks</b>, add this endpoint with <code>checkout.session.completed</code>,{' '}
              <code>invoice.paid</code> and <code>charge.refunded</code>:
            </>
          }
        >
          <CopyField value={`${origin}/api/webhooks/stripe/${site.id}`} />
        </Step>
        <Step n={2} title="Paste its signing secret:">
          <SecretField
            value={form.stripe_webhook_secret ?? ''}
            configured={!!site.stripe_webhook_secret}
            onChange={(v) => set({ stripe_webhook_secret: v })}
            onSave={() => save({ stripe_webhook_secret: form.stripe_webhook_secret ?? '' }, 'Stripe settings saved')}
          />
        </Step>
        <Step n={3} title="Pass the visitor to your checkout:">
          <Code label="checkout.ts">{`const jar = await cookies(); // next/headers

await stripe.checkout.sessions.create({
  success_url: 'https://${site.domain}/thanks?session_id={CHECKOUT_SESSION_ID}',
  metadata: {
    ml_visitor_id: jar.get('ml_vid')?.value ?? '',
    ml_session_id: jar.get('ml_sid')?.value ?? '',
    ml_site_id: '${site.id}', // only needed if one Stripe account sells for several sites
  },
});`}</Code>
          <p className="text-stone-500">
            Using <b>Payment Links</b>? No code needed. Set the link’s confirmation page to redirect to{' '}
            <code>https://{site.domain}/thanks?session_id={'{CHECKOUT_SESSION_ID}'}</code>.
          </p>
        </Step>
      </Steps>
      <ProviderFooter />
    </>
  );
}

function PolarSetup({ site, origin, form, set, save }: RevenueProps) {
  const [token, setToken] = useState('');
  const [sandbox, setSandbox] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState('');
  const [importError, setImportError] = useState('');
  const successUrl = `https://${site.domain}/thanks?checkout_id={CHECKOUT_ID}`;

  async function importOrders() {
    setImporting(true);
    setImportError('');
    let page: number | null = 1;
    let processed = 0;
    try {
      while (page !== null) {
        setProgress(`Importing page ${page} · ${processed} eligible orders processed`);
        const result: { processed: number; nextPage: number | null } = await api(`/api/sites/${site.id}/import/polar`, {
          method: 'POST', json: { token: token.trim(), page, sandbox },
        });
        processed += result.processed;
        page = result.nextPage;
      }
      setProgress(`Import complete · ${processed} eligible orders processed`);
      setToken('');
    } catch (e) {
      setProgress(`${processed} eligible orders processed`);
      setImportError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <Steps>
        <Step n={1} title={<>In Polar → <b>Settings → Webhooks</b>, add a Raw endpoint. Select API version <code>{POLAR_API_VERSION}</code> and subscribe to <code>order.paid</code> and <code>order.refunded</code>.</>}>
          <CopyField value={`${origin}/api/webhooks/polar/${site.id}`} />
        </Step>
        <Step n={2} title="Connect this site to Polar.">
          <label className="block text-sm font-medium" htmlFor="polar-products">Product IDs</label>
          <p className="text-stone-500">If this Polar organization sells for multiple sites, enter the product IDs that belong to {site.name}. A blank list accepts all products.</p>
          <input id="polar-products" className="input font-mono" value={form.polar_product_ids ?? ''}
            onChange={(e) => set({ polar_product_ids: e.target.value })} />
          <p>Paste the webhook signing secret and save.</p>
          <SecretField
            value={form.polar_webhook_secret ?? ''}
            configured={!!site.polar_webhook_secret}
            onChange={(v) => set({ polar_webhook_secret: v })}
            onSave={() => save({ polar_webhook_secret: form.polar_webhook_secret ?? '', polar_product_ids: form.polar_product_ids ?? '' }, 'Polar settings saved')}
          />
        </Step>
        <Step n={3} title="Link orders to the visits that led to them.">
          <p>Marcel Analytics tags Polar Checkout Links automatically on pages that load the tracker. For server-created checkouts, pass the attribution cookies in the checkout metadata.</p>
          <Code label="checkout.ts">{`const jar = await cookies(); // next/headers

await polar.checkouts.create({
  products: ['YOUR_POLAR_PRODUCT_ID'],
  metadata: {
    ml_visitor_id: jar.get('ml_vid')?.value ?? '',
    ml_session_id: jar.get('ml_sid')?.value ?? '',
  },
  successUrl: '${successUrl}',
});`}</Code>
          <p className="text-stone-500">For either checkout type, send customers to this success URL with the tracker installed as a fallback.</p>
          <CopyField value={successUrl} />
        </Step>
      </Steps>
      <details className="mt-5 border-t border-stone-100 pt-4 text-sm">
        <summary className="cursor-pointer font-medium text-stone-600">Import past Polar orders</summary>
        <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); void importOrders(); }}>
          <p className="text-stone-500">Use an organization access token with <code>orders:read</code>. Marcel Analytics uses it for this import and merges orders it already has.</p>
          <label className="block" htmlFor="polar-import-token">Polar access token</label>
          <input id="polar-import-token" className="input font-mono" type="password" autoComplete="off" value={token}
            onChange={(e) => setToken(e.target.value)} disabled={importing} required />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} disabled={importing} />
            Use Polar Sandbox
          </label>
          <button className="btn-dark" disabled={importing || !token.trim()}>{importing ? 'Importing…' : 'Import orders'}</button>
          {progress && <p role="status" className="text-stone-500">{progress}</p>}
          {importError && <p role="alert" className="text-red-600">{importError}</p>}
        </form>
      </details>
      <ProviderFooter note="Orders without a visitor match still count toward site revenue." />
    </>
  );
}

function RazorpaySetup({ site, origin, form, set, save }: RevenueProps) {
  return (
    <>
      <Steps>
        <Step
          n={1}
          title={
            <>
              In Razorpay → <b>Account &amp; Settings → Webhooks</b>, add this URL, type a secret, and select{' '}
              <code>payment.captured</code>, <code>order.paid</code>, <code>payment_link.paid</code>,{' '}
              <code>subscription.charged</code> and <code>refund.processed</code>:
            </>
          }
        >
          <CopyField value={`${origin}/api/webhooks/razorpay/${site.id}`} />
        </Step>
        <Step n={2} title="Connect this site to Razorpay.">
          <label className="block text-sm font-medium" htmlFor="razorpay-filter">Payment link or plan IDs (optional)</label>
          <p className="text-stone-500">
            If this Razorpay account sells for several sites, list the payment links (<code>plink_…</code>) and subscription plans
            (<code>plan_…</code>) that belong to {site.name}, or add <code>ml_site_id</code> to the notes below. Blank accepts all payments.
          </p>
          <input id="razorpay-filter" className="input font-mono" placeholder="plink_abc123, plan_def456" value={form.razorpay_filter_ids ?? ''}
            onChange={(e) => set({ razorpay_filter_ids: e.target.value })} />
          <p className="mt-3 text-sm font-medium">Webhook secret (the one you typed in Razorpay)</p>
          <SecretField
            value={form.razorpay_webhook_secret ?? ''}
            configured={!!site.razorpay_webhook_secret}
            onChange={(v) => set({ razorpay_webhook_secret: v })}
            onSave={() => save({ razorpay_webhook_secret: form.razorpay_webhook_secret ?? '', razorpay_filter_ids: form.razorpay_filter_ids ?? '' }, 'Razorpay settings saved')}
          />
        </Step>
        <Step n={3} title="Pass the visitor as notes on the order, payment link or subscription:">
          <Code label="checkout.ts">{`const jar = await cookies(); // next/headers
const notes = {
  ml_visitor_id: jar.get('ml_vid')?.value ?? '',
  ml_session_id: jar.get('ml_sid')?.value ?? '',
  ml_site_id: '${site.id}', // only needed if one Razorpay account sells for several sites
};

await razorpay.orders.create({ amount: 49900, currency: 'INR', notes });`}</Code>
          <p className="text-stone-500">
            Razorpay Checkout in the browser? Put the same keys in its <code>notes</code> option. Payment links with a{' '}
            <code>callback_url</code> on this site are also matched on the return page (Razorpay adds{' '}
            <code>?razorpay_payment_id=</code>).
          </p>
        </Step>
      </Steps>
      <ProviderFooter note="Payments in another currency are converted to this site's currency. No notes? Payments are still matched by return page, email or timing." />
    </>
  );
}

function ApiSetup({ site, origin, onKeyRotated }: RevenueProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function rotate() {
    setBusy(true);
    try {
      const result = await api<{ api_key: string }>(`/api/sites/${site.id}/rotate-key`, { method: 'POST' });
      onKeyRotated(result.api_key);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not rotate the API key.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">Send payments from your backend using this site’s API key.</p>
      <div className="mb-4 flex gap-2">
        <Input className="font-mono" readOnly aria-label="Server API key" value={site.api_key || 'Reveal your server key above'} />
        <AlertDialog open={open} onOpenChange={next => { if (!busy) setOpen(next); setError(''); }}>
          <AlertDialogTrigger render={<Button variant="outline" />}>Rotate</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Rotate the API key?</AlertDialogTitle>
              <AlertDialogDescription>The current key will stop working immediately for payments, goals and bot analytics.</AlertDialogDescription>
            </AlertDialogHeader>
            {error && <p role="alert">{error}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={busy} onClick={rotate}>Rotate key</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <Code label="POST /api/v1/payments">{`curl -X POST ${origin}/api/v1/payments \\
  -H "Authorization: Bearer ${site.api_key || 'MARCEL_ANALYTICS_API_KEY'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "transaction_id": "txn_123",
    "amount": 29.99,
    "currency": "${site.currency}",
    "visitor_id": "<ml_vid cookie>",
    "email": "jane@acme.com"
  }'`}</Code>
      <ProviderFooter note="Send refunded: true for a refund or renewal: true for a recurring payment." />
    </>
  );
}

function ProviderFooter({ note = 'No metadata? Payments are still matched by return page, email or timing.' }: { note?: string }) {
  return (
    <p className="mt-5 border-t border-stone-100 pt-4 text-sm text-stone-500">
      {note}
    </p>
  );
}

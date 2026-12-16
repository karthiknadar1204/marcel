import { useEffect, useState } from 'react';
import { IconChartDots, IconCreditCard, IconSettings, IconCode, IconTools, IconKey } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConnectAI } from '../components/ConnectAI';
import { Notifications } from '../components/NotificationsModal';
import { Code, CopyField } from '../components/Copy';
import { DatafastImport } from '../components/DatafastImport';
import { Installation } from '../components/Installation';
import { GeneralSettings } from '../components/GeneralSettings';
import { Section } from '../components/SettingsSection';
import { Revenue } from '../components/Revenue';
import { LinkBuilder } from '../components/LinkBuilder';
import { BOT_SNIPPET } from '../lib/aiPrompt';
import { api, type Site } from '../lib/api';

const tabs = [
  { id: 'install', label: 'Installation', compact: 'Install', icon: IconCode },
  { id: 'events', label: 'Events & API', compact: 'Events', icon: IconChartDots },
  { id: 'payments', label: 'Payments', icon: IconCreditCard },
  { id: 'tools', label: 'Tools', icon: IconTools },
  { id: 'general', label: 'General', icon: IconSettings },
];

export function Settings({ initialSite }: { initialSite: Site }) {
  const [site, setSite] = useState(initialSite);
  const siteId = initialSite.id;
  const [form, setForm] = useState<Partial<Site>>(initialSite);
  const [saved, setSaved] = useState('');
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(''), 2400);
    return () => clearTimeout(timer);
  }, [saved]);
  const [error, setError] = useState('');
  const origin = window.location.origin;
  const [key, setKey] = useState('');
  async function reveal() {
    if (key) return setKey('');
    try {
      setKey((await api<{api_key:string}>(`/api/sites/${siteId}/key`)).api_key);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    const pending = ['stripe','dodo','razorpay','polar'].some(provider =>
      site[`${provider}_webhook_secret` as keyof Site] && !site.verified?.[provider]);
    if (site.installed_at && !pending) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const latest = await api<Site>(`/api/sites/${siteId}`).catch(() => null);
      if (latest && (latest.installed_at !== site.installed_at || JSON.stringify(latest.verified) !== JSON.stringify(site.verified))) setSite(latest);
    }, site.installed_at ? 30000 : 5000);
    return () => clearInterval(timer);
  }, [site,siteId]);

  async function save(patch: Partial<Site>, msg = 'Saved') {
    setError('');
    try {
      const s = await api<Site>(`/api/sites/${siteId}`, { method: 'PATCH', json: patch });
      setSite(s);
      setForm(current => ({...current, ...Object.fromEntries(
        Object.keys(patch).filter(key => key.endsWith('_webhook_secret')).map(key => [key, s[key as keyof Site] ?? ''])
      )}));
      setSaved(msg);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const set = (patch: Partial<Site>) => setForm(current => ({ ...current, ...patch }));
  const serverKey = <Section title="Server API key" desc="Use this key on the server for payments, custom goals and crawler events.">
    <Button variant="outline" onClick={reveal}><IconKey />{key ? 'Hide API key' : 'Reveal API key'}</Button>
    {key && <div className="mt-3"><CopyField value={key} /></div>}
  </Section>;

  return <Tabs className="analytics-settings" defaultValue="install" onValueChange={() => setKey('')}>
    <div className="analytics-settings-bar">
      <TabsList aria-label="Analytics settings" variant="line">
        {tabs.map(({ id, label, compact, icon: Icon }) => <TabsTrigger value={id} key={id} aria-label={label}>
          <Icon />{compact ? <><span className="max-sm:hidden">{label}</span><span className="sm:hidden">{compact}</span></> : label}
        </TabsTrigger>)}
      </TabsList>
      <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground" role="status">
        <span className={`size-2 rounded-full ${site.installed_at ? 'bg-emerald-400' : 'bg-amber-400'}`} />
        {site.installed_at ? 'Tracking active' : 'Waiting for first pageview'}
      </span>
    </div>
    <TabsContent value="install"><Installation site={site} origin={origin} /></TabsContent>
    <TabsContent value="events" className="analytics-sections">
      {serverKey}
      <Section title="Track goals" desc="Button clicks and key actions, shown in the Goals tab.">
        <Code label="HTML / JS">{`<button data-ml-goal="signup">Get started</button>

window.marcelAnalytics('goal', 'signup', { plan: 'pro' });
window.marcelAnalytics('identify', { email: user.email, name: user.name });`}</Code>
      </Section>

      <Section title="Bot analytics" desc="Report crawler requests from your website’s backend.">
        <p className="mb-3 text-muted-foreground">Store your server key in <code>MARCEL_ANALYTICS_API_KEY</code>. Forward crawler requests in the background from your middleware.</p>
        <Code label="Server middleware">{BOT_SNIPPET(origin)}</Code>
        <p className="mt-3 text-muted-foreground">Marcel stores the hostname and path. Crawler names come from user agents and can be spoofed.</p>
      </Section>
    </TabsContent>
    <TabsContent value="payments" className="analytics-sections">
      {origin.startsWith('http://') && <p className="text-sm text-amber-700">Payment webhooks need a public HTTPS address for Marcel.</p>}
      {serverKey}
      <Revenue site={{ ...site, api_key: key }} origin={origin} form={form} set={set} save={save} onKeyRotated={setKey} />
      <Section title="Payment notifications"><Notifications sites={[site]} /></Section>
    </TabsContent>
    <TabsContent value="tools" className="analytics-sections">
      <LinkBuilder key={site.domain} domain={site.domain} />
      <Section
        title="Import data"
        desc="Import historical visitors, pageviews, sources, and revenue from DataFast or Plausible CSV / ZIP exports."
      >
        <DatafastImport site={site} onSuccess={() => setSaved('Data imported!')} />
      </Section>

      <Section title="AI assistants" desc="Give an assistant read-only access to analytics for this environment.">
        <AssistantConnection />
      </Section>

    </TabsContent>
    <TabsContent value="general" className="analytics-sections">
      <GeneralSettings site={site} origin={origin} form={form} set={set} save={save}
        onShare={share_token => setSite(current => ({ ...current, share_token }))} onError={setError} />
    </TabsContent>
    {(saved || error) && <div role={error ? 'alert' : 'status'}
      className="fixed bottom-6 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg border bg-popover px-4 py-2 text-sm shadow-lg">
      {error || saved}
      {error && <Button variant="ghost" size="sm" onClick={() => setError('')}>Dismiss</Button>}
    </div>}
  </Tabs>;
}

function AssistantConnection() {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>Connect via MCP</Button>
    {open && <ConnectAI open onClose={() => setOpen(false)} />}
  </>;
}

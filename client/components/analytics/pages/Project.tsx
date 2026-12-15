import { useState, type FormEvent } from 'react';
import { IconArrowRight, IconChartLine, IconSettings } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, type Site } from '../lib/api';
import { useApi } from '../lib/useApi';
import { TimezoneSelect, CurrencySelect } from '../components/SiteFields';
import { DashboardSkeleton } from '../components/Skeleton';
import { DashboardView } from './Dashboard';
import { Settings } from './Settings';

type Environment = 'production' | 'preview';
type Props = { name: string; production: string; previews: string[] };

function hostname(url: string) {
  if (!url) return '';
  return new URL(url.includes('://') ? url : 'https://' + url).hostname;
}

function Setup({name,production,previews,environment}: Props & {environment: Environment}) {
  const [domain,setDomain] = useState(() => hostname(environment === 'production' ? production : previews[0] ?? ''));
  const [timezone,setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [currency,setCurrency] = useState('USD');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function enable(event:FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const site = await api<Site>('/api/sites',{method:'POST',json:{name,domain,environment,timezone,currency}});
      location.replace(`?site=${site.id}&settings=1`);
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
  }
  return <form className="card mx-auto mt-10 max-w-xl overflow-hidden" onSubmit={enable}>
    <div className="space-y-5 p-5 sm:p-7">
      <div className="flex size-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50"><IconChartLine size={21} /></div>
      <div>
        <h2 className="text-xl font-semibold">Set up web analytics</h2>
        <p className="mt-1.5 text-sm leading-6 text-zinc-500">Track visitors, traffic sources and conversions for {name}. You can connect payments later.</p>
      </div>
      <label className="block"><span className="label">Website domain</span>
        <Input required list="analytics-domains" className="bg-black" value={domain} onChange={e => setDomain(e.target.value)} placeholder="example.com" />
        <datalist id="analytics-domains">{(environment === 'preview' ? previews : [production]).map(url => <option key={url} value={hostname(url)} />)}</datalist>
      </label>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <label className="min-w-0"><span className="label">Time zone</span><TimezoneSelect value={timezone} onChange={setTimezone} /></label>
        <label><span className="label">Currency</span><CurrencySelect value={currency} onChange={setCurrency} /></label>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </div>
    <div className="flex items-center justify-between gap-4 border-t border-zinc-200 bg-zinc-50 px-5 py-4 sm:px-7">
      <p className="text-xs text-zinc-500">Next, install the tracking script.</p>
      <Button type="submit" disabled={busy}>{busy ? 'Enabling…' : 'Enable analytics'} <IconArrowRight /></Button>
    </div>
  </form>;
}

export default function Project(props:Props) {
  const {data,error} = useApi<Site[]>('/api/sites');
  const params = new URLSearchParams(location.search);
  const selected = data?.find(s => s.id === params.get('site'));
  const environment = selected?.environment ?? (params.get('environment') === 'preview' ? 'preview' : 'production');
  const site = data?.find(s => s.environment === environment);
  const settings = !!selected && params.has('settings');
  return <div className="analytics">
    <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 pb-5">
      <h1 className="mr-auto text-2xl font-semibold">{settings ? 'Analytics settings' : 'Web Analytics'}</h1>
      <nav aria-label="Analytics environment" className="tabs">
        {(['production','preview'] as const).map(env =>
          <a key={env} className={`tab capitalize ${env === environment ? 'tab-active' : ''}`}
            href={`?environment=${env}`} aria-current={env === environment ? 'page' : undefined}>{env}</a>)}
      </nav>
      {site && !settings && <a className="btn h-9" href={`?site=${site.id}&settings=1`}><IconSettings size={16}/> Settings &amp; install</a>}
    </div>
    {error ? <p className="py-8 text-sm" role="alert">{error}</p> : !data ? <DashboardSkeleton /> :
      !site ? <Setup {...props} environment={environment} /> :
      settings ? <Settings siteId={site.id} /> : <>
        {!site.installed_at && <a className="mt-4 flex items-center gap-2 text-sm text-zinc-500 hover:text-ink" href={`?site=${site.id}&settings=1`}>
          <span className="size-2 rounded-full bg-amber-500" />Waiting for the first pageview. View installation steps <IconArrowRight size={14} />
        </a>}
        <DashboardView site={site} base={`/api/sites/${site.id}`} />
      </>}
  </div>;
}

import { useState, type FormEvent } from 'react';
import { IconArrowRight, IconChartLine, IconChevronDown, IconCode, IconGlobe, IconRadar } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { api, type Site } from '../lib/api';
import { TimezoneSelect, CurrencySelect } from './SiteFields';

export type AnalyticsProject = { name: string; production: string; previews: string[] };

export function Setup({ name, production, previews, environment }: AnalyticsProject & { environment: 'production' | 'preview' }) {
  const hosts = (environment === 'preview' ? previews : [production]).filter(Boolean).map(url => new URL(url).hostname);
  const [domain, setDomain] = useState(hosts[0] ?? '');
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [currency, setCurrency] = useState('USD');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function enable(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const site = await api<Site>('/api/sites', { method: 'POST', json: { name, domain, environment, timezone, currency } });
      location.replace(`?site=${site.id}&settings=1`);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : 'Could not enable analytics.');
    }
  }

  return <div className="analytics-setup">
    <form onSubmit={enable} className="min-w-0">
      <Card className="workspace-panel gap-6 pt-6 ring-0 sm:[--card-spacing:--spacing(6)]">
        <CardHeader className="gap-2">
          <IconChartLine className="mb-2 size-6" />
          <CardTitle><h2>Set up web analytics</h2></CardTitle>
          <p className="text-muted-foreground">Measure visits, referrals and conversions for <span className="text-foreground">{name}</span>.</p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2.5">
            <Label htmlFor="site-domain">Website domain</Label>
            <div className="flex gap-2">
              <Input id="site-domain" required className="h-10" value={domain} autoCapitalize="none" spellCheck={false}
                onChange={e => setDomain(e.target.value)} placeholder="example.com" />
              {hosts.length > 0 && <DropdownMenu>
                <DropdownMenuTrigger render={<Button type="button" variant="outline" className="h-10" aria-label="Choose deployment domain" />}>
                  <IconGlobe /><IconChevronDown />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-fit max-w-[min(90vw,30rem)]">
                  {hosts.map(host => <DropdownMenuItem key={host} onClick={() => setDomain(host)}><span className="wrap-anywhere">{host}</span></DropdownMenuItem>)}
                </DropdownMenuContent>
              </DropdownMenu>}
            </div>
            {!production && environment === 'production' && <p className="text-[13px] text-muted-foreground">
              Enter your production domain or deploy to production first. {previews.length > 0 &&
                <a className="text-blue-400 hover:underline" href="?environment=preview">Set up a preview instead</a>}
            </p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <div className="min-w-0 space-y-2.5"><Label htmlFor="site-zone">Time zone</Label>
              <TimezoneSelect id="site-zone" value={timezone} onChange={setTimezone} /></div>
            <div className="space-y-2.5"><Label htmlFor="site-currency">Currency</Label>
              <CurrencySelect id="site-currency" value={currency} onChange={setCurrency} /></div>
          </div>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end bg-white/[.025] py-4">
          <Button type="submit" size="lg" disabled={busy || !domain.trim()}>
            {busy ? <><Spinner />Enabling…</> : <>Enable analytics <IconArrowRight /></>}
          </Button>
        </CardFooter>
      </Card>
    </form>
    <aside className="analytics-guide">
      <h2>Getting started</h2>
      <ol>
        <li><IconGlobe /><div>Choose a domain<p>Production and preview traffic are tracked separately.</p></div></li>
        <li><IconCode /><div>Install tracking<p>Use the AI prompt or copy a Next.js or HTML snippet.</p></div></li>
        <li><IconRadar /><div>Verify your first visit<p>Open the deployed site to confirm that events reach Marcel.</p></div></li>
      </ol>
    </aside>
  </div>;
}

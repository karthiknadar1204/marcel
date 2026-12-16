import { useState, type FormEvent } from 'react';
import { IconArrowUpRight, IconTrash } from '@tabler/icons-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { api, type Site } from '../lib/api';
import { CopyField } from './Copy';
import { CurrencySelect, TimezoneSelect } from './SiteFields';
import { Section } from './SettingsSection';

type Props = {
  site: Site;
  origin: string;
  form: Partial<Site>;
  set: (patch: Partial<Site>) => void;
  save: (patch: Partial<Site>) => Promise<void>;
  onShare: (token: string | null) => void;
  onError: (message: string) => void;
};

function Sharing({ site, origin, onShare, onError }: Pick<Props, 'site' | 'origin' | 'onShare' | 'onError'>) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const shared = !!site.share_token;
  const url = `${origin}/share/${site.share_token}`;
  async function toggle() {
    setBusy(true);
    onError('');
    try {
      const result = await api<{ share_token: string | null }>(`/api/sites/${site.id}/share`, {
        method: 'POST', json: { enabled: !shared },
      });
      onShare(result.share_token);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Could not change dashboard access.');
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  return <Section title="Public dashboard" desc="Share a read-only dashboard without visitor names, emails or profiles.">
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor="public-dashboard">{shared ? 'Anyone with the link can view' : 'Only you can view'}</Label>
      <Switch id="public-dashboard" aria-label="Share the dashboard publicly" checked={shared} disabled={busy}
        onCheckedChange={() => shared ? setConfirm(true) : void toggle()} />
    </div>
    {shared && <div className="mt-4 space-y-2">
      <CopyField value={url} />
      <a className="inline-flex items-center gap-1 text-blue-400 hover:underline" href={url} target="_blank" rel="noreferrer">
        Open public dashboard <IconArrowUpRight size={15} />
      </a>
    </div>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Turn off public access?</AlertDialogTitle>
          <AlertDialogDescription>The current link will stop working. Turning sharing back on creates a new link.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={toggle}>Turn off</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Section>;
}

function DeleteAnalytics({ site }: { site: Site }) {
  const [domain, setDomain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (domain !== site.domain || busy) return;
    setBusy(true);
    try {
      await api(`/api/sites/${site.id}`, { method: 'DELETE' });
      location.replace(`?environment=${site.environment}`);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : 'Could not delete analytics.');
    }
  }

  return <AlertDialog onOpenChange={() => { setDomain(''); setError(''); }}>
    <AlertDialogTrigger render={<Button variant="destructive" />}><IconTrash />Delete analytics</AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete {site.environment} analytics?</AlertDialogTitle>
        <AlertDialogDescription>This permanently removes all analytics data for this environment.</AlertDialogDescription>
      </AlertDialogHeader>
      <Label className="block wrap-anywhere leading-5" htmlFor="confirm-domain">Type <code>{site.domain}</code> to confirm.</Label>
      <Input id="confirm-domain" autoComplete="off" value={domain} onChange={event => setDomain(event.target.value)} />
      {error && <p role="alert">{error}</p>}
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" disabled={domain !== site.domain || busy} onClick={remove}>Delete analytics</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

export function GeneralSettings({ site, origin, form, set, save, onShare, onError }: Props) {
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    await save({ name: form.name, domain: form.domain, timezone: form.timezone, currency: form.currency });
    setBusy(false);
  }
  return <>
    <Section title="Site preferences" desc="Choose the domain, reporting time zone and currency for this environment.">
      <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2.5"><Label htmlFor="analytics-name">Name</Label>
          <Input id="analytics-name" className="h-10" required maxLength={100} value={form.name} onChange={e => set({ name: e.target.value })} /></div>
        <div className="space-y-2.5"><Label htmlFor="analytics-domain">Domain</Label>
          <Input id="analytics-domain" className="h-10" required value={form.domain} spellCheck={false} onChange={e => set({ domain: e.target.value })} /></div>
        <div className="min-w-0 space-y-2.5"><Label htmlFor="analytics-timezone">Time zone</Label>
          <TimezoneSelect id="analytics-timezone" value={form.timezone ?? site.timezone} onChange={timezone => set({ timezone })} /></div>
        <div className="space-y-2.5"><Label htmlFor="analytics-currency">Revenue currency</Label>
          <CurrencySelect id="analytics-currency" value={form.currency ?? site.currency} onChange={currency => set({ currency })} /></div>
        <Button type="submit" disabled={busy} className="justify-self-end sm:col-span-2">{busy ? 'Saving…' : 'Save changes'}</Button>
      </form>
    </Section>
    <Section title="Your visits" desc="Open the site to exclude or include visits from this browser.">
      <div className="flex flex-wrap gap-3 text-blue-400">
        <a href={`https://${site.domain}/?ml_ignore=true`} rel="noreferrer" target="_blank" className="hover:underline">Exclude my visits ↗</a>
        <a href={`https://${site.domain}/?ml_ignore=false`} rel="noreferrer" target="_blank" className="hover:underline">Include my visits ↗</a>
      </div>
    </Section>
    <Sharing site={site} origin={origin} onShare={onShare} onError={onError} />
    <Section title="Delete analytics" desc={`Permanently remove tracking and data for the ${site.environment} environment.`}>
      <DeleteAnalytics site={site} />
    </Section>
  </>;
}

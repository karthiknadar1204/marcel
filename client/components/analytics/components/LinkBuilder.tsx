import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Choice } from './SiteFields';
import { CopyField } from './Copy';
import { Section } from './SettingsSection';

const PRESETS = [
  { label: 'X / Twitter', source: 'x', medium: 'social' },
  { label: 'LinkedIn', source: 'linkedin', medium: 'social' },
  { label: 'Reddit', source: 'reddit', medium: 'social' },
  { label: 'YouTube', source: 'youtube', medium: 'video' },
  { label: 'Medium', source: 'medium', medium: 'article' },
  { label: 'Newsletter', source: 'newsletter', medium: 'email' },
  { label: 'Product Hunt', source: 'producthunt', medium: 'referral' },
];

export function LinkBuilder({ domain }: { domain: string }) {
  const [url, setUrl] = useState(`https://${domain}/`);
  const [preset, setPreset] = useState(PRESETS[0]);
  const [campaign, setCampaign] = useState('');
  let built = '';
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', preset.source);
    u.searchParams.set('utm_medium', preset.medium);
    if (campaign.trim()) u.searchParams.set('utm_campaign', campaign.trim().toLowerCase().replace(/\s+/g, '-'));
    built = u.toString();
  } catch {}
  return (
    <Section title="Create a campaign link" desc="Choose where you’ll share this link. Marcel adds tracking tags so you can compare visits and revenue in the Campaign report.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <Label className="mb-2" htmlFor="campaign-page">Page</Label>
          <Input id="campaign-page" className="h-10" value={url} onChange={e => setUrl(e.target.value)} />
        </div>
        <div>
          <Label className="mb-2" htmlFor="campaign-source">Source</Label>
          <Choice id="campaign-source" value={preset.label} options={PRESETS.map(p => p.label)}
            onChange={value => setPreset(PRESETS.find(p => p.label === value) ?? preset)} />
        </div>
        <div className="sm:col-span-2">
          <Label className="mb-2" htmlFor="campaign-name">Campaign name (optional)</Label>
          <Input className="h-10" id="campaign-name" placeholder="launch-tweet" value={campaign} onChange={e => setCampaign(e.target.value)} />
        </div>
      </div>
      {built && (
        <div className="mt-4">
          <CopyField value={built} />
        </div>
      )}
    </Section>
  );
}

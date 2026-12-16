import { useState } from 'react';
import { IconAlertTriangle, IconArrowUpRight, IconBrandNextjs, IconChevronDown, IconCode, IconSparkles } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { buildAiPrompt } from '../lib/aiPrompt';
import type { Site } from '../lib/api';
import { Code, CopyButton, CopyField } from './Copy';

function AiPrompt({ prompt }: { prompt: string }) {
  return <Collapsible>
    <p className="mb-4 leading-6 text-muted-foreground">Paste this prompt into your coding assistant to install tracking, configure goals and verify events for this project.</p>
    <div className="flex flex-wrap items-center gap-2">
      <CopyButton text={prompt} label="Copy AI prompt" primary />
      <CollapsibleTrigger render={<Button variant="outline" className="group" />}>
        Preview prompt <IconChevronDown className="group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
    </div>
    <CollapsibleContent>
      <pre tabIndex={0} className="mt-4 max-h-80 overflow-auto rounded-lg border bg-black p-4 font-mono text-xs leading-5 whitespace-pre-wrap text-neutral-300">{prompt}</pre>
    </CollapsibleContent>
  </Collapsible>;
}

function NextInstall({ origin, attributes, id }: { origin: string; attributes: string; id: string }) {
  return <div className="space-y-3">
    <p className="text-muted-foreground">Import Script and place the component inside the root layout’s body.</p>
    <Code label="app/layout.tsx">{`import Script from 'next/script';

<Script
  data-website-id="${id}"${attributes}
  src="${origin}/js/script.js"
  strategy="afterInteractive"
/>`}</Code>
    <Collapsible>
      <CollapsibleTrigger className="group flex items-center gap-2 text-muted-foreground hover:text-foreground">
        Same-origin proxy (optional) <IconChevronDown size={15} className="group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-3 space-y-3">
        <p className="text-muted-foreground">Add these rewrites and use the local script path in place of the direct URL.</p>
        <Code label="next.config.js">{`async rewrites() {
  return [
    { source: '/stats/script.js', destination: '${origin}/js/script.js' },
    { source: '/stats/event', destination: '${origin}/api/event' },
  ];
}`}</Code>
        <Code label="app/layout.tsx">{`<Script data-website-id="${id}"${attributes} data-api="/stats/event" src="/stats/script.js" />`}</Code>
      </CollapsibleContent>
    </Collapsible>
  </div>;
}

export function Installation({ site, origin }: { site: Site; origin: string }) {
  const [cookieless, setCookieless] = useState(false);
  const local = /^(?:.+\.)?localhost$|^127\./.test(site.domain);
  const attributes = (local ? ' data-allow-localhost' : '') + (cookieless ? ' data-cookieless' : '');
  return <div className="analytics-setup">
    <div className="min-w-0 space-y-4">
      <Card className="workspace-panel ring-0 sm:[--card-spacing:--spacing(5)]">
        <CardHeader><h2>Install tracking</h2></CardHeader>
        <CardContent>
          <Tabs defaultValue="ai" className="gap-4">
            <TabsList aria-label="Installation method" className="max-w-full">
              <TabsTrigger value="ai"><IconSparkles />AI prompt</TabsTrigger>
              <TabsTrigger value="next"><IconBrandNextjs />Next.js</TabsTrigger>
              <TabsTrigger value="html"><IconCode />HTML</TabsTrigger>
            </TabsList>
            <TabsContent value="ai"><AiPrompt prompt={buildAiPrompt(site, origin, attributes)} /></TabsContent>
            <TabsContent value="next"><NextInstall origin={origin} id={site.id} attributes={attributes} /></TabsContent>
            <TabsContent value="html" className="space-y-3">
              <p className="text-muted-foreground">Add this script to the <code>&lt;head&gt;</code> of every page.</p>
              <Code label="HTML">{`<script defer
  data-website-id="${site.id}"${attributes}
  src="${origin}/js/script.js">
</script>`}</Code>
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter className="gap-3 bg-white/[.025] py-4">
          <div className="mr-auto space-y-1.5">
            <Label htmlFor="cookieless">Cookieless tracking</Label>
            <p className="text-[13px] text-muted-foreground">Updates the prompt and script for your next deployment.</p>
          </div>
          <Switch id="cookieless" checked={cookieless} onCheckedChange={setCookieless} />
        </CardFooter>
      </Card>
      <Card className="workspace-panel gap-2 px-5 py-4 ring-0">
        <h2>{site.installed_at ? 'Tracking active' : 'Verify installation'}</h2>
        <p className="leading-6 text-muted-foreground">{site.installed_at ?
          'Marcel has received a pageview. Open the dashboard to see your visitors.' :
          'Deploy the change, then visit your website in a new tab. The status updates automatically when the first pageview arrives.'}</p>
        {!local && <a className="flex w-fit items-center gap-1 text-blue-400 hover:underline" href={`https://${site.domain}`} target="_blank" rel="noreferrer">
          Visit website <IconArrowUpRight size={15} /></a>}
      </Card>
    </div>
    <aside className="min-w-0 space-y-4">
      <div className="analytics-guide">
        <h2>Site details</h2>
        <dl className="space-y-4 text-sm">
          <div><dt>Domain</dt><dd className="break-all font-mono text-[13px]">{site.domain}</dd></div>
          <div><dt>Website ID</dt><dd><CopyField value={site.id} /></dd></div>
          <div><dt>Time zone</dt><dd>{site.timezone}</dd></div>
          <div><dt>Revenue currency</dt><dd>{site.currency}</dd></div>
        </dl>
      </div>
      {(local || origin.startsWith('http://')) && <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-[13px] leading-5 text-amber-800">
        <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1.5">
          <strong className="font-medium">Local configuration</strong>
          {local && <p>Update the domain in General before tracking a live site.</p>}
          {origin.startsWith('http://') && <p>Live websites and payment webhooks need a public HTTPS address for Marcel.</p>}
        </div>
      </div>}
    </aside>
  </div>;
}

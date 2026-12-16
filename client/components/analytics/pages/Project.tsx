import { IconArrowRight, IconSettings } from '@tabler/icons-react';
import { buttonVariants } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import type { Site } from '../lib/api';
import { useApi } from '../lib/useApi';
import { Setup, type AnalyticsProject } from '../components/Setup';
import { DashboardSkeleton } from '../components/Skeleton';
import { DashboardView } from './Dashboard';
import { Settings } from './Settings';

export default function Project(props: AnalyticsProject) {
  const { data, error } = useApi<Site[]>('/api/sites');
  const params = new URLSearchParams(location.search);
  const selected = data?.find(s => s.id === params.get('site'));
  const environment = selected?.environment ?? (params.get('environment') === 'preview' ? 'preview' : 'production');
  const site = data?.find(s => s.environment === environment);
  const settings = params.has('settings');
  function switchEnvironment(env: string) {
    const match = data?.find(item => item.environment === env);
    if (!match) return `?environment=${env}`;
    return `?site=${match.id}${settings ? '&settings=1' : ''}`;
  }
  return <div className="analytics">
    <div className="flex flex-wrap items-center gap-3 border-b pb-5">
      <h1 className="mr-auto max-sm:w-full">{settings && site ? 'Analytics settings' : 'Web Analytics'}</h1>
      <ButtonGroup aria-label="Analytics environment">
        {(['production', 'preview'] as const).map(env =>
          <a key={env} data-slot="button" className={buttonVariants({
            variant: env === environment ? 'secondary' : 'outline', className: 'capitalize',
          })} href={switchEnvironment(env)} aria-current={env === environment ? 'page' : undefined}>{env}</a>)}
      </ButtonGroup>
      {site && <a className={buttonVariants({ variant: 'outline', className: 'max-sm:ml-auto' })} href={`?site=${site.id}${settings ? '' : '&settings=1'}`}>
        {settings ? <>Dashboard <IconArrowRight /></> : <><IconSettings />Settings<span className="max-sm:hidden"> &amp; install</span></>}
      </a>}
    </div>
    {error ? <p className="py-8 text-sm" role="alert">{error}</p> : !data ? <DashboardSkeleton /> :
      !site ? <Setup {...props} environment={environment} /> :
      settings ? <Settings key={site.id} initialSite={site} /> : <>
        {!site.installed_at && <a className="mt-4 flex items-center gap-2 text-sm text-zinc-500 hover:text-ink" href={`?site=${site.id}&settings=1`}>
          <span className="size-2 rounded-full bg-amber-500" />Waiting for the first pageview. View installation steps <IconArrowRight size={14} />
        </a>}
        <DashboardView site={site} base={`/api/sites/${site.id}`} />
      </>}
  </div>;
}

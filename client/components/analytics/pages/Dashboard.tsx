import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardSkeleton } from '../components/Skeleton';
import { Glyph } from '../components/Glyph';
import { BotAnalytics } from '../components/BotAnalytics';
import { navigate } from '../lib/navigation';
import { GoalsPanel } from '../components/GoalsPanel';
import { OverviewCard } from '../components/OverviewCard';
import { Panel, renderLabel } from '../components/Panel';
import { Toolbar } from '../components/Toolbar';
import { VisitorModal } from '../components/VisitorModal';
import { qs, type Overview, type Site } from '../lib/api';
import { DashContext, type Dash } from '../lib/context';
import { fmtMoney } from '../lib/format';
import { usePref } from '../lib/prefs';
import { useApi } from '../lib/useApi';
import { useQueryState } from '../lib/useQueryState';

const LiveView = lazy(() => import('../components/LiveView'));

const FILTER_LABELS: Record<string, { label: string; dim: string }> = {
  channel: { label: 'Channel', dim: 'channel' },
  source: { label: 'Referrer', dim: 'source' },
  utm_campaign: { label: 'Campaign', dim: 'campaign' },
  utm_term: { label: 'Keyword', dim: 'keyword' },
  utm_source: { label: 'UTM source', dim: 'utm_source' },
  utm_medium: { label: 'UTM medium', dim: 'utm_medium' },
  ref: { label: 'Ref', dim: 'ref' },
  country: { label: 'Country', dim: 'country' },
  region: { label: 'Region', dim: 'region' },
  city: { label: 'City', dim: 'city' },
  browser: { label: 'Browser', dim: 'browser' },
  os: { label: 'OS', dim: 'os' },
  device: { label: 'Device', dim: 'device' },
  page: { label: 'Visited page', dim: 'page' },
  entry_page: { label: 'Entry page', dim: 'entry_page' },
  hostname: { label: 'Hostname', dim: 'hostname' },
  goal: { label: 'Completed goal', dim: 'goal' },
};

export function SharedDashboard({ token }: { token: string }) {
  const base = `/api/share/${token}`;
  const { data, error } = useApi<Pick<Site, 'id' | 'name' | 'domain' | 'timezone' | 'currency' | 'created_at'>>(`${base}/site`);
  const site = useMemo<Site | null>(() => (data ? { ...data, api_key: '', dodo_webhook_secret: null } : null), [data]);
  useEffect(() => {
    if (data) document.title = `${data.name} analytics | Marcel Analytics`;
  }, [data]);
  if (error) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">This dashboard isn’t shared</h1>
        <p className="mt-3 text-stone-600">The link is wrong, or its owner turned sharing off.</p>
      </div>
    );
  }
  if (!site) return <DashboardSkeleton />;
  return <DashboardView site={site} base={base} shared />;
}

export function DashboardView({ site, base, shared = false }: { site: Site; base: string; shared?: boolean }) {
  const siteId = site.id;
  const [q, update] = useQueryState(shared ? `share_${siteId}` : siteId);
  const [reloadKey, setReloadKey] = useState(0);
  const [visitor, setVisitor] = useState<string | null>(null);
  const [live, setLive] = useState(() => new URLSearchParams(window.location.search).get('live') === '1');
  const sentinel = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) setLive(true);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting));
    io.observe(el);
    const root = document.documentElement;
    root.style.overflowAnchor = 'none';
    return () => {
      io.disconnect();
      root.style.overflowAnchor = '';
    };
  }, []);
  const [compare, setCompare] = usePref('ml_chart_compare', false);
  const [chartKey, setChartKey] = useState(0);
  const { data: overview, loading, error: reportError } = useApi<Overview>(
    `${base}/overview?${qs(q, compare ? { compare: 1 } : {})}`,
    reloadKey + chartKey,
  );

  const addFilter = useCallback((key: string, value: string) => update({ filters: { ...q.filters, [key]: value } }), [q.filters, update]);
  const removeFilter = (key: string) => {
    const rest = {...q.filters};
    delete rest[key];
    update({ filters: rest });
  };

  const openVisitor = useCallback(
    (id: string) => {
      if (!shared) setVisitor(id);
    },
    [shared],
  );

  const dash: Dash = useMemo(() => {
    const decimals = overview?.decimals ?? 2;
    return {
      site,
      base,
      shared,
      q,
      reloadKey,
      decimals,
      money: (minor, compact) => fmtMoney(minor, site.currency, decimals, compact),
      addFilter,
      openVisitor,
    };
  }, [site, base, shared, q, reloadKey, overview?.decimals, addFilter, openVisitor]);

  return (
    <DashContext.Provider value={dash}>
      <div className="mx-auto max-w-[1480px] pb-6">
        <div ref={sentinel} className="h-px" aria-hidden />
        <div
          className={`sticky top-[var(--header-height,0px)] z-[9] border-b bg-paper/95 backdrop-blur transition-[padding,border-color] duration-200 motion-reduce:transition-none sm:px-6 ${
            stuck ? 'border-stone-200 py-2' : 'border-transparent pb-0 pt-4'
          }`}
        >
          <Toolbar
            compact={stuck}
            site={site}
            q={q}
            update={update}
            overview={overview}
            onRefresh={() => setReloadKey((k) => k + 1)}
            onLive={() => setLive(true)}
            loading={loading}
          />

          {Object.keys(q.filters).length > 0 && (
            <div className={`${stuck ? 'mt-2' : 'mt-4'} flex flex-wrap items-center gap-2`}>
              {Object.entries(q.filters).map(([k, v]) => (
                <span key={k} className="flex items-center gap-2 rounded-xl border border-stone-200 bg-surface py-1 pl-3 pr-1 text-sm shadow-card">
                  <span className="text-stone-500">{FILTER_LABELS[k]?.label ?? k} is</span>
                  <span className="flex items-center gap-1.5 font-medium">{renderLabel(FILTER_LABELS[k]?.dim ?? k, { label: v || null })}</span>
                  <button className="flex h-6 w-6 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-ink" onClick={() => removeFilter(k)} aria-label="Remove filter">
                    <Glyph name="x" size={14} />
                  </button>
                </span>
              ))}
              <button className="text-sm text-stone-500 underline-offset-2 hover:underline" onClick={() => update({ filters: {} })}>
                Clear all
              </button>
            </div>
          )}
        </div>

        <div className="mt-4">
          {reportError && <p role="alert" className="p-4 text-sm text-red-400">{reportError}</p>}
          <OverviewCard
            data={overview}
            loading={loading}
            onLive={() => setLive(true)}
            compare={compare}
            setCompare={setCompare}
            onChanged={() => setChartKey((k) => k + 1)}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 min-[1150px]:grid-cols-2">
          <Panel
            tabs={[
              { label: 'Channel', dim: 'channel', filter: 'channel' },
              { label: 'Referrer', dim: 'source', filter: 'source' },
              { label: 'Campaign', dim: 'campaign', filter: 'utm_campaign' },
              { label: 'Keyword', dim: 'keyword', filter: 'utm_term' },
            ]}
          />
          <Panel
            tabs={[
              { label: 'Country', dim: 'country', filter: 'country' },
              { label: 'Region', dim: 'region', filter: 'region' },
              { label: 'City', dim: 'city', filter: 'city' },
            ]}
          />
          <Panel
            tabs={[
              { label: 'Page', dim: 'page', filter: 'page' },
              { label: 'Entry page', dim: 'entry_page', filter: 'entry_page' },
              { label: 'Exit link', dim: 'exit_link' },
              { label: 'Hostname', dim: 'hostname', filter: 'hostname' },
            ]}
          />
          <Panel
            tabs={[
              { label: 'Browser', dim: 'browser', filter: 'browser' },
              { label: 'OS', dim: 'os', filter: 'os' },
              { label: 'Device', dim: 'device', filter: 'device' },
            ]}
          />
        </div>

        <div className="mt-4">
          <GoalsPanel totalVisitors={overview?.current.visitors ?? 0} />
        </div>

        <BotAnalytics key={site.id} />

        <p className="mt-8 text-center text-xs text-stone-400">
          Times in {site.timezone} · Revenue in {site.currency} ·{' '}
          {shared ? (
            <span>Marcel Analytics</span>
          ) : (
            <button className="underline-offset-2 hover:underline" onClick={() => navigate(`/site/${site.id}/settings`)}>
              Settings & install
            </button>
          )}
        </p>
      </div>
      {live && (
        <Suspense fallback={<div className="fixed inset-0 z-50 bg-[#070b1a]" />}>
          <LiveView onClose={() => setLive(false)} />
        </Suspense>
      )}
      {!shared && <VisitorModal key={visitor ?? 'none'} visitorId={visitor} onClose={() => setVisitor(null)} />}
    </DashContext.Provider>
  );
}

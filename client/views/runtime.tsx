"use client";

import { IconListDetails, IconPlayerPause, IconPlayerPlay, IconRefresh, IconScan } from "@tabler/icons-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MetricFilters, MobileFilters, resetFilters, RuntimeSearch, type ReleaseOption } from "@/components/runtime/filters";
import { RuntimeDetails } from "@/components/runtime/details";
import { RuntimeRows } from "@/components/runtime/rows";
import { Histogram } from "@/components/runtime/histogram";
import { changeFilters, useRuntime } from "@/hooks/use-runtime";
import type { View } from "@/types/runtime";

const MetricsGrid = dynamic(() => import("@/components/runtime/metrics").then(m => m.MetricsGrid), {
  loading: () => <Loading metrics />,
});

function Loading({ metrics }: { metrics: boolean }) {
  return <div className={metrics ? "metric-grid" : "rt-loading"} role="status" aria-label="Loading runtime data">
    {Array.from({ length: metrics ? 8 : 10 }, (_, i) => <Skeleton key={i} className={metrics ? "h-56" : "h-7"} />)}
  </div>;
}

type Props = { id: string; workspace: string; view: View; releases?: ReleaseOption[] };
export function RuntimeView({ id, workspace, view, releases }: Props) {
  const { query, params, endpoint, live, setLive, offline, refresh, stats, cdn, rows, error, more, isValidating } = useRuntime(id, view);
  const root = `/${workspace}/projects/${id}`;
  const metrics = view === "observability";
  const traces = view === "traces";
  const spans = traces && params.get("view") === "spans";
  const selected = params.get("request");
  const title = metrics ? "Observability" : traces ? "Traces" : "Logs";
  return <div className="runtime-view">
    <header className="rt-heading">
      <h1>{title}</h1>
      {traces && <div className="runtime-toggle">
        <button aria-pressed={!spans} onClick={() => changeFilters({ view: "" })}>Traces</button>
        <button aria-pressed={spans} onClick={() => changeFilters({ view: "spans" })}>Spans</button>
      </div>}
      {view === "logs" && <Link href={root + "/build-logs"}>Build logs</Link>}
      {metrics && <Link href={root + "/logs"}>Request logs</Link>}
    </header>
    <div className="rt-toolbar">
      {metrics ? <MetricFilters /> : <>
        <RuntimeSearch view={view} initial={query.get("q") ?? ""} />
        <MobileFilters releases={releases ?? []} />
      </>}
      <Button variant="outline" aria-pressed={live} className="rt-live" onClick={() => setLive(!live)}>
        {live ? <IconPlayerPause /> : <IconPlayerPlay />}{live && offline ? "Reconnecting" : "Live"}
      </Button>
      <Button size="icon" variant="outline" disabled={isValidating} onClick={() => refresh()} aria-label="Refresh">
        <IconRefresh className={isValidating ? "motion-safe:animate-spin" : undefined} />
      </Button>
    </div>
    {error ? <div className="rt-empty" role="alert">Couldn’t load {title.toLowerCase()}.
      <Button variant="outline" onClick={resetFilters}>Reset filters</Button><Button onClick={() => refresh()}>Retry</Button>
    </div> : !stats ? <Loading metrics={metrics} /> : metrics ?
      <MetricsGrid cdn={cdn} stats={stats} root={root} filters={query.toString()} /> :
      <>
        {!traces && <Histogram stats={stats} />}
        <RuntimeRows rows={rows} traces={traces} spans={spans} query={query.get("q") ?? ""} />
        {rows.length === 0 && <div className="rt-empty">
          {traces ? <IconScan /> : <IconListDetails />}
          <h2>No {traces ? "traces" : "requests"} in this view</h2>
          <p>Try another time range or send a request to a deployment.</p>
          {params.size > 0 && <Button variant="outline" onClick={resetFilters}>Reset filters</Button>}
        </div>}
        {rows.length > 0 && <footer className="rt-more">
          <span>{rows.length.toLocaleString()} of {stats.totals.total.toLocaleString()} requests</span>
          {more && <Button variant="outline" disabled={isValidating} onClick={more}>Load more</Button>}
        </footer>}
      </>}
    {selected && <RuntimeDetails key={selected} endpoint={endpoint} id={selected} root={root}
      span={params.get("span")} trace={traces} />}
  </div>;
}

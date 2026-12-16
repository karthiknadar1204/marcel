"use client";

import { IconChartLine, IconCheck, IconChevronRight, IconBrandGithub, IconWorld, IconCloudUpload, IconArrowRight } from "@tabler/icons-react";
import Link from "next/link";
import useSWR from "swr";
import type { Site, Overview } from "@/components/analytics/lib/api";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { buckets, count, percentage, readRuntime } from "@/lib/runtime";
import type { CdnMetrics, RuntimePage } from "@/types/runtime";

type Props = { path: string; projectId: string; live: boolean; customDomain: boolean };
const options = { revalidateOnFocus: false, shouldRetryOnError: false };

function Trend({ values, area = false }: { values: number[]; area?: boolean }) {
  if (values.length < 2) return null;
  const peak = Math.max(1, ...values);
  const points = values.map((n, i) => `${i * 240 / (values.length - 1)},${56 - 52 * n / peak}`).join(" ");
  return <svg viewBox="0 0 240 60" preserveAspectRatio="none" aria-hidden="true"
    className={area ? "mt-auto h-24 w-full" : "h-8 w-full"}>
    {area && <polygon points={`0,60 ${points} 240,60`} fill="#0070f3" opacity=".13" />}
    <polyline points={points} stroke="#2388ff" strokeWidth="1.6" fill="none" vectorEffect="non-scaling-stroke" />
  </svg>;
}

function Activity({ api, live }: { api: string; live: boolean }) {
  const { data, error } = useSWR<RuntimePage>(api + "/runtime?range=360", readRuntime, options);
  const cdn = useSWR<CdnMetrics>(live ? api + "/runtime/cdn?range=360" : null, readRuntime, options);
  if (error) return <p className="text-muted-foreground">Request metrics unavailable</p>;
  if (!data?.stats) return <Skeleton className="h-36 w-full" />;
  const series = buckets(data.stats);
  const { total, failed, invocations } = data.stats.totals;
  const rate = percentage(failed, total);
  const edge = cdn.data?.state === "ready" && cdn.data.reported ? cdn.data : null;
  const metrics = [
    edge ? { label: "CDN requests", value: count(edge.total), values: edge.series.map(v => v.total) }
      : { label: "Runtime requests", value: count(total), values: series.map(v => v.total) },
    { label: "Function invocations", value: count(invocations), values: series.map(v => v.invocations) },
    { label: "Error rate", value: rate === null ? "—" : count(rate) + "%", values: series.map(v => v.rate ?? 0) },
  ];
  return <dl className="grid grow content-between gap-3">
    {metrics.map(({ label, value, values }) => <div key={label} className="grid grid-cols-[auto_1fr] items-center gap-x-4">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="row-start-2 tabular-nums">{value}</dd>
      <dd aria-hidden="true" className="col-start-2 row-span-2 row-start-1 min-w-0"><Trend values={values} /></dd>
    </div>)}
  </dl>;
}

function Visitors({ site, api }: { site: Site; api: string }) {
  const { data, error } = useSWR<Overview>(api + "/analytics/sites/" + site.id + "/overview?period=7d&granularity=day", readRuntime, options);
  if (error) return <p className="px-4 text-muted-foreground">Visitor data unavailable</p>;
  if (!data) return <Skeleton className="mx-4 h-32" />;
  return <>
    <div className="px-4">{count(data.current.visitors)} {data.current.visitors === 1 ? "visitor" : "visitors"}
      <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        <span className={`size-2 rounded-full ${data.online ? "bg-emerald-400" : "bg-neutral-600"}`} />{count(data.online)} online
      </div>
    </div>
    <Trend values={data.series.map(point => point.visitors)} area />
  </>;
}

export function OverviewInsights({ path, projectId, live, customDomain }: Props) {
  const api = "/api/projects/" + projectId;
  const { data: sites, error } = useSWR<Site[]>(api + "/analytics/sites", readRuntime, options);
  const site = sites?.find(s => s.environment === "production") ?? sites?.[0];
  const analytics = path + "/analytics" + (site ? "?site=" + site.id + (site.installed_at ? "" : "&settings=1") : "");
  const steps = [
    { icon: IconBrandGithub, label: "Import repository", href: path + "/settings?edit=1", done: true },
    { icon: IconCloudUpload, label: "Deploy to production", href: path + "/deployments", done: live },
    { icon: IconWorld, label: "Add a custom domain", href: path + "/domains", done: customDomain },
    { icon: IconChartLine, label: "Enable web analytics", href: analytics, done: Boolean(site?.installed_at) },
  ];
  return <div className="overview-insights">
    <Card className="workspace-panel gap-3 p-4 ring-0">
      <h2>Project setup <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-xs text-muted-foreground">
        {steps.filter(s => s.done).length}/{steps.length}
      </span></h2>
      <ul className="grid grow gap-1.5">
        {steps.map(({ icon: Icon, label, href, done }) => <li key={label}>
          <Link href={href} data-done={done} className="overview-step">
            <Icon /><span className="truncate">{label}</span>
            {done ? <IconCheck className="ml-auto" aria-label="Complete" /> : <IconChevronRight className="ml-auto" />}
          </Link>
        </li>)}
      </ul>
    </Card>
    <Card className="workspace-panel gap-4 p-4 ring-0">
      <h2><Link href={path + "/observability?range=360"}>Observability <small>6h</small><IconChevronRight /></Link></h2>
      <Activity api={api} live={live} />
    </Card>
    <Card className="workspace-panel gap-4 pb-0 ring-0">
      <h2 className="px-4"><Link href={analytics}>Analytics <small>{site?.environment === "preview" && "Preview · "}7d</small><IconChevronRight /></Link></h2>
      {error ? <p className="px-4 text-muted-foreground">Analytics unavailable</p> : !sites ? <Skeleton className="mx-4 mb-4 h-32" /> :
        site?.installed_at ? <Visitors api={api} site={site} /> :
        <div className="flex grow flex-col justify-center gap-2 px-4 pb-5">
          <IconChartLine className="text-muted-foreground" />
          <p>{site ? "Waiting for the first pageview" : "Track visitors and conversions"}</p>
          <Link href={analytics} className="flex w-fit items-center gap-1 text-sm text-blue-400 hover:underline">
            {site ? "View installation steps" : "Set up analytics"} <IconArrowRight size={15} />
          </Link>
        </div>}
    </Card>
  </div>;
}

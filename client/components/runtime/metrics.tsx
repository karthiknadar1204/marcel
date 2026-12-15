import { buckets, count, duration, percentage, time } from "@/lib/runtime";
import type { CdnMetrics, Stats } from "@/types/runtime";
import { MetricCard } from "./metric-card";

type Cdn = { data?: CdnMetrics; failed: boolean } | null;
type Props = { stats: Stats; cdn: Cdn; root: string; filters: string };

const quantity = (n: number, noun: string) => count(n) + " " + noun + (n === 1 ? "" : "s");

function cdnMessage(cdn: Cdn) {
  if (!cdn) return "Preview URLs go directly to Lambda.";
  if (cdn.failed) return "CloudFront metrics unavailable. Try refreshing.";
  if (!cdn.data) return "Loading CloudFront requests…";
  if (cdn.data.state === "unconfigured") return "No production CDN connected.";
  if (!cdn.data.reported) return "No requests reported by CloudFront yet.";
}

function CdnRequests({ cdn }: { cdn: Cdn }) {
  const report = cdn?.data?.state === "ready" && !cdn.failed ? cdn.data : null;
  const empty = cdnMessage(cdn);
  return <MetricCard
    title="CDN requests" source="CloudFront" unit="count" color="#4598ff"
    help="Sum of viewer requests to the production CloudFront distribution, including cache hits and misses. Direct Lambda URLs bypass the CDN. CloudFront reports in whole minutes and the latest counts can arrive late."
    value={report?.reported ? report.total : null}
    label={report ? "Production · through " + time(report.end).slice(0, 5) : "Production only"}
    points={report?.series.map(({ timestamp, total }) => ({ timestamp, value: total })) ?? []}
    interval={report ? report.end - report.start : 0} empty={empty}
  />;
}

export function MetricsGrid({ stats, cdn, root, filters }: Props) {
  const points = buckets(stats);
  const t = stats.totals;
  const query = new URLSearchParams(filters);
  query.set("status", "failed");
  const logs = root + "/logs?" + filters;
  const noRequests = t.total ? undefined : "No requests in this time range";
  const noReports = noRequests ?? (t.invocations ? undefined : "No Lambda reports in this time range");
  const timing = count(t.timed) + " of " + count(t.total) + " timed";
  function plot(key: Exclude<keyof typeof points[number], "timestamp">) {
    return { interval: stats.interval, points: points.map(row => ({ timestamp: row.timestamp, value: row[key] })) };
  }

  return <div className="metric-grid">
    <CdnRequests cdn={cdn} />
    <MetricCard title="Function invocations" source="Lambda" unit="count" color="#45d5cb" href={logs}
      help="Counts each distinct request with a Lambda execution report, including errors and timeouts. A cold start means Lambda reported initialization time. Requests served from the CDN cache never run the function."
      value={t.invocations} label={quantity(t.cold, "cold start")} empty={noRequests} {...plot("invocations")} />
    <MetricCard title="Runtime requests" unit="count" color="#4598ff" href={logs}
      help="Counts unique request IDs recorded by Marcel in the selected environment, even if the final Lambda report is still pending. Requests per minute equals the count divided by the number of minutes selected."
      value={t.total} label={count(t.total / (stats.interval / 60000)) + " / min"} empty={noRequests} {...plot("total")} />
    <MetricCard title="Function error rate" unit="percent" color="#ff6666" href={root + "/logs?" + query}
      help="Failed requests divided by all runtime requests, multiplied by 100. A 5xx response, Lambda error or timeout counts once. Timeouts are included in the error count even if a response was already sent."
      value={percentage(t.failed, t.total)} label={quantity(t.failed, "error") + " · " + quantity(t.timeout, "timeout")}
      empty={noRequests} {...plot("rate")} />
    <MetricCard title="Request duration" unit="duration" color="#ad88ff" href={root + "/traces?" + filters}
      help="Marcel sorts recorded request durations. p50 is the median and p95 is the time at or below which about 95% finished. Missing timings are excluded. This measures server handling time, excluding cold starts and browser rendering."
      value={t.p95} label={"p95 · p50 " + duration(t.p50) + " · " + timing}
      empty={noRequests ?? (t.timed ? undefined : "No recorded request durations")} {...plot("p95")} />
    <MetricCard title="Timing coverage" unit="percent" color="#ad88ff" href={logs}
      help="Requests with a recorded duration divided by all runtime requests, multiplied by 100. Older deployments, interrupted requests and pending logs may lack timings. Low coverage can hide slow requests in p50 and p95."
      value={percentage(t.timed, t.total)} label={timing + " · " + count(t.total - t.timed) + " missing"}
      empty={noRequests} {...plot("coverage")} />
    <MetricCard title="Compute time" unit="duration" color="#eca642" href={logs}
      help="Sum of Lambda execution durations, including time waiting for databases and APIs. Concurrent runs each contribute their full duration. AWS reports billed duration separately."
      value={t.invocations ? t.compute : null} label="Total execution time" empty={noReports} {...plot("compute")} />
    <MetricCard title="Peak memory" unit="memory" color="#4598ff" href={logs}
      help="Highest memory usage reported by Lambda in the period. Reused environments can retain an earlier peak. Allocated memory is the largest configured memory limit in these reports."
      value={t.memory} label={t.capacity ? count(t.capacity) + " MB allocated" : "No reports"}
      empty={noReports} {...plot("memory")} />
  </div>;
}

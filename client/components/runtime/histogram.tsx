import { buckets, time } from "@/lib/runtime";
import type { Stats } from "@/types/runtime";

export function tick(value: number, interval: number) {
  if (interval <= 86400000) return time(value).slice(0, 5);
  return new Date(value).toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

export function Histogram({ stats }: { stats: Stats }) {
  const points = buckets(stats);
  const max = Math.max(...points.map(p => p.total), 1);
  return <figure className="runtime-histogram" aria-label="Requests over time">
    <div>{points.map(({ timestamp, total, failed }) =>
      <div key={timestamp} title={`${new Date(timestamp).toLocaleString()} · ${total} requests · ${failed} errors`}>
        <i style={{ height: (total - failed) / max * 100 + "%" }} />
        <i style={{ height: failed / max * 100 + "%" }} />
      </div>)}</div>
    <figcaption>{[0, 0.25, 0.5, 0.75, 1].map(offset =>
      <span key={offset}>{tick(stats.start + offset * stats.interval, stats.interval)}</span>)}</figcaption>
  </figure>;
}

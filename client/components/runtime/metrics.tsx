import { tick } from "./histogram";
import { IconChevronRight } from "@tabler/icons-react";
import Link from "next/link";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { buckets, duration } from "@/lib/runtime";
import type { Stats } from "@/types/runtime";

const count = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const percent = (n: number) => count(n) + "%";
const memory = (n: number) => count(n) + " MB";
export function MetricsGrid({ stats, root, filters }: { stats: Stats; root: string; filters: string }) {
  const points = buckets(stats);
  const t = stats.totals;
  const link = (section: string, extra: Record<string, string>) => {
    const query = new URLSearchParams(filters);
    for (const [key, value] of Object.entries(extra)) query.set(key, value);
    return root + "/" + section + "?" + query;
  };
  function axis(key: string, value: number) {
    if (key === "rate") return value + "%";
    if (key === "memory") return value + " MB";
    if (key === "compute" || key === "p95") return value >= 1000 ? count(value / 1000) + "s" : count(value) + "ms";
    return Intl.NumberFormat("en", { notation: "compact" }).format(value);
  }
  const cards = [
    { key: "total", title: "Requests", value: count(t.total), label: count(t.total / (stats.interval / 60000)) + " / min", color: "#4598ff", format: count, href: link("logs", {}) },
    { key: "p95", title: "Request duration", value: duration(t.p95), label: "p95 · p50 " + duration(t.p50), color: "#ad88ff", format: duration, href: link("traces", {}) },
    { key: "rate", title: "Function error rate", value: t.total ? percent(100 * t.failed / t.total) : "—", label: count(t.failed) + " errors · " + count(t.timeout) + " timeouts", color: "#ff6666", format: percent, href: link("logs", { status: "failed" }) },
    { key: "invocations", title: "Function invocations", value: count(t.invocations), label: count(t.cold) + " cold starts", color: "#45d5cb", format: count, href: link("logs", {}) },
    { key: "compute", title: "Compute time", value: duration(t.compute), label: "Total execution time", color: "#eca642", format: duration, href: link("logs", {}) },
    { key: "memory", title: "Peak memory", value: t.memory ? memory(t.memory) : "—", label: t.capacity ? memory(t.capacity) + " allocated" : "No reports", color: "#4598ff", format: memory, href: link("logs", {}) },
  ];
  return <div className="metric-grid">
    {cards.map(({ key, title, href, value, label, color, format }) =>
      <section className="metric-card" key={key}>
        <Link href={href}>{title}<IconChevronRight /></Link>
        <div><strong>{value}</strong><small>{label}</small></div>
        <div className="metric-plot">
          {t.total === 0 ? <p>No requests in this time range</p> : key === "p95" && t.p95 === null ?
            <p>No request timings in this time range</p> :
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={points} margin={{ left: 0, top: 10, right: 16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#242424" />
                <XAxis dataKey="timestamp" tickFormatter={v => tick(v, stats.interval)} tickLine={false} axisLine={false} minTickGap={50} />
                <YAxis width={key === "memory" ? 57 : 47} tickLine={false} axisLine={false} tickCount={4}
                  domain={key === "rate" ? [0, 100] : [0, "auto"]} allowDecimals={key !== "total" && key !== "invocations"}
                  tickFormatter={v => axis(key, v)} />
                <Tooltip labelFormatter={v => new Date(Number(v)).toLocaleString()} formatter={v => [format(Number(v)), title]}
                  contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 6 }} />
                <Line type="stepAfter" dataKey={key} stroke={color} strokeWidth={1.6}
                  dot={key === "p95" || key === "memory" ? { r: 2, fill: color } : false}
                  isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>}
        </div>
      </section>)}
  </div>;
}

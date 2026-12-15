import { IconChevronRight, IconInfoCircle } from "@tabler/icons-react";
import Link from "next/link";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { count, duration } from "@/lib/runtime";
import { tick } from "./histogram";

const compact = new Intl.NumberFormat("en", { notation: "compact" });
const formatters = {
  count,
  percent: (n: number) => count(n) + "%",
  memory: (n: number) => count(n) + " MB",
  duration,
};

type Unit = keyof typeof formatters;
type Card = {
  title: string;
  help: string;
  href?: string;
  source?: string;
  value: number | null;
  label: string;
  unit: Unit;
  color: string;
  points: { timestamp: number; value: number | null }[];
  interval: number;
  empty?: string;
};

function axis(unit: Unit, value: number) {
  if (unit === "count") return compact.format(value);
  if (unit === "duration") return value >= 1000 ? count(value / 1000) + "s" : count(value) + "ms";
  return formatters[unit](value);
}

export function MetricCard({ title, help, href, source, value, label, unit, color, points, interval, empty }: Card) {
  const format = formatters[unit];
  return (
    <section className="metric-card" aria-label={title}>
      <header>
        {href ? <Link href={href}>{title}<IconChevronRight /></Link> : <span>{title}</span>}
        <Popover>
          <PopoverTrigger openOnHover delay={150} aria-label={`How Marcel calculates ${title}`}>
            <IconInfoCircle />
          </PopoverTrigger>
          <PopoverContent side="top" className="max-w-[90vw] gap-1 border border-neutral-700 bg-neutral-900 p-3 shadow-lg">
            <PopoverTitle className="text-sm font-medium">{title}</PopoverTitle>
            <PopoverDescription className="text-[13px] leading-5 text-neutral-300">{help}</PopoverDescription>
          </PopoverContent>
        </Popover>
        {source && <small className="metric-source">{source}</small>}
      </header>
      <div><strong>{value === null ? "—" : format(value)}</strong><small>{label}</small></div>
      <div className="metric-plot">
        {empty ? <p>{empty}</p> : (
          <ResponsiveContainer width="100%" height={145} minWidth={0}>
            <LineChart data={points} margin={{ left: 0, top: 10, right: 16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#242424" />
              <XAxis dataKey="timestamp" tickFormatter={v => tick(v, interval)} tickLine={false} axisLine={false} minTickGap={50} />
              <YAxis width={unit === "memory" ? 60 : 48} tickLine={false} axisLine={false} tickCount={unit === "percent" ? 5 : 4}
                domain={unit === "percent" ? [0, 100] : [0, "auto"]} allowDecimals={unit !== "count"}
                tickFormatter={v => axis(unit, v)} />
              <Tooltip labelFormatter={v => new Date(Number(v)).toLocaleString()} formatter={v => [format(Number(v)), title]}
                contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 6 }} />
              <Line type="stepAfter" dataKey="value" stroke={color} strokeWidth={1.6}
                dot={unit === "count" ? false : { r: 2, fill: color }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

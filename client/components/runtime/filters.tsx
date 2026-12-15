"use client";

import { IconArrowLeft, IconCalendar, IconChevronDown, IconFilter, IconSearch } from "@tabler/icons-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { changeFilters } from "@/hooks/use-runtime";
import type { View } from "@/types/runtime";

export type ReleaseOption = { id: string; label: string };
const ranges = { "30": "Last 30 minutes", "60": "Last hour", "360": "Last 6 hours", "720": "Last 12 hours", "1440": "Last 24 hours", "10080": "Last 7 days" };
const environments = { production: "Production", preview: "Preview" };
const statuses = { "2xx": "2xx Success", "3xx": "3xx Redirect", "4xx": "4xx Client error", "5xx": "5xx Server error", failed: "Function errors", timeout: "Timeouts" };
const levels = { error: "Error", warn: "Warning", info: "Info", log: "Log", debug: "Debug" };
const methods = Object.fromEntries(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map(value => [value, value]));
const minimum = { "100": "≥ 100 ms", "500": "≥ 500 ms", "1000": "≥ 1 second", "5000": "≥ 5 seconds" };

export function Choice({ name, label, options, fallback }: {
  name: string; label: string; options: Record<string, string>; fallback?: string;
}) {
  const query = useSearchParams();
  const selected = query.get(name) || fallback || "";
  const items = Object.entries(options).map(([value, label]) => ({ value, label }));
  if (!fallback) items.unshift({ value: "", label: "All " + label.toLowerCase() });
  if (selected && !Object.hasOwn(options, selected)) items.push({ value: selected, label: selected.slice(0, 12) });
  return <Select items={items} value={selected} onValueChange={value => changeFilters({ [name]: value ?? "" })}>
    <SelectTrigger aria-label={label}>
      {name === "range" && <IconCalendar />}<SelectValue />
    </SelectTrigger>
    <SelectContent align="start" alignItemWithTrigger={false} className="max-w-[min(24rem,90vw)]">
      {items.map(({ label, value }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
    </SelectContent>
  </Select>;
}

export function MetricFilters() {
  return <div className="metric-filters">
    <Choice name="environment" label="Environments" options={environments} />
    <Choice name="range" label="Timeline" options={ranges} fallback="720" />
  </div>;
}

export function resetFilters() {
  window.history.replaceState(null, "", window.location.pathname);
}

export function RuntimeFilters({ releases }: { releases: ReleaseOption[] }) {
  const query = useSearchParams();
  const filters = [
    ["environment", "Environments", environments],
    ["status", "Status codes", statuses],
    ["level", "Log levels", levels],
    ["method", "Methods", methods],
    ["minimum", "Durations", minimum],
    ["deployment", "Deployments", Object.fromEntries(releases.map(item => [item.id, item.label]))],
  ] as const;
  return <div className="runtime-filters">
    <header><strong>Filters</strong><Button variant="outline" size="xs" disabled={!query.size} onClick={resetFilters}>Reset</Button></header>
    <Choice name="range" label="Timeline" options={ranges} fallback="30" />
    <details open={query.has("path") || undefined}>
      <summary><IconChevronDown />Request path{query.has("path") && <i />}</summary>
      <form className="rt-path-filter" onSubmit={event => {
        event.preventDefault();
        changeFilters({ path: String(new FormData(event.currentTarget).get("path") ?? "").trim() });
      }}>
        <Input key={query.get("path")} name="path" aria-label="Exact request path" maxLength={1024} placeholder="/api/time"
          defaultValue={query.get("path") ?? ""} />
        <Button size="sm" variant="outline" type="submit">Apply</Button>
      </form>
    </details>
    {filters.map(([name, label, options]) =>
      <details key={name} open={query.has(name) || undefined}>
        <summary><IconChevronDown />{label}{query.has(name) && <i />}</summary>
        <Choice name={name} label={label} options={options} />
      </details>)}
  </div>;
}

export function RuntimeSidebar({ root, view, releases }: { root: string; view: "logs" | "traces"; releases: ReleaseOption[] }) {
  return <nav className="runtime-nav" aria-label="Project monitoring">
    <Link className="runtime-back" href={root}><IconArrowLeft />Project overview</Link>
    <div className="runtime-toggle">
      <Link href={root + "/logs"} aria-current={view === "logs" ? "page" : undefined}>Logs</Link>
      <Link href={root + "/traces"} aria-current={view === "traces" ? "page" : undefined}>Traces</Link>
    </div>
    <RuntimeFilters releases={releases} />
    <Link href={root + "/observability"}>Observability</Link>
    <Link href={root + "/build-logs"}>Build logs</Link>
  </nav>;
}

export function MobileFilters({ releases }: { releases: ReleaseOption[] }) {
  return <Popover>
    <PopoverTrigger render={<Button variant="outline" size="icon" className="runtime-mobile-filter" aria-label="Filters" />}>
      <IconFilter />
    </PopoverTrigger>
    <PopoverContent className="max-h-[75svh] overflow-y-auto bg-black" align="end">
      <RuntimeFilters releases={releases} />
    </PopoverContent>
  </Popover>;
}

export function RuntimeSearch({ view, initial }: { view: View; initial: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.value = initial;
    return () => clearTimeout(timer.current);
  }, [initial]);
  useEffect(() => {
    function focus(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  const label = view === "logs" ? "Search logs" : "Search traces and spans";
  return <label className="runtime-search"><IconSearch />
    <Input type="search" aria-label={label} maxLength={160} ref={input} placeholder={label + "…"}
      defaultValue={initial} onChange={event => {
        const q = event.target.value;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => changeFilters({ q }), 300);
      }} />
    <kbd>/</kbd>
  </label>;
}

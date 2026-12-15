import type { DeploymentSummary } from "@/types/projects";
import type { Stats } from "@/types/runtime";

export async function readRuntime<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 404 ? "This request is unavailable or has expired." : "Couldn’t load runtime data.");
  return response.json();
}

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function count(n: number) {
  return numberFormat.format(n);
}

export function duration(ms: number | null) {
  if (ms === null) return "—";
  if (ms >= 1000) return (ms / 1000).toFixed(2) + " s";
  if (ms < 0.1) return "<0.1 ms";
  return (ms < 10 ? ms.toFixed(1) : Math.round(ms)) + " ms";
}

export function time(value: number | string) {
  return new Date(value).toLocaleTimeString("en-GB", { hour12: false });
}

export function percentage(part: number, total: number) {
  return total ? 100 * part / total : null;
}

export function buckets({ start, interval, series }: Stats) {
  const byIndex = new Map(series.map(item => [item.bucket, item]));
  return Array.from({ length: 60 }, (_, index) => {
    const tick = byIndex.get(index);
    const timestamp = start + index * interval / 60;
    return {
      timestamp, total: tick?.total ?? 0, failed: tick?.failed ?? 0, timeout: tick?.timeout ?? 0,
      rate: tick ? percentage(tick.failed, tick.total) : null,
      coverage: tick ? percentage(tick.timed, tick.total) : null,
      p95: tick?.p95 ?? null, invocations: tick?.invocations ?? 0,
      compute: tick?.invocations ? tick.compute : null, memory: tick?.memory ?? null,
    };
  });
}

export function releaseOptions(deployments: DeploymentSummary[]) {
  return deployments.map(({ id, branch, commitSha, environment }) => ({
    id, label: `${commitSha.slice(0, 7)} · ${branch} · ${environment} · ${id.slice(0, 6)}`,
  }));
}

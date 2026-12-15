import type { DeploymentEnvironment } from "./projects";

export type View = "logs" | "traces" | "observability";
export type Span = {
  id: string;
  parent?: string;
  name: string;
  kind: "runtime" | "database" | "http" | "server" | "app";
  start: number;
  duration: number;
  error: boolean;
};
export type Invocation = {
  requestId: string;
  method: string | null;
  path: string | null;
  status: number | null;
  startedAt: string;
  duration: number | null;
  failure: "timeout" | "error" | null;
  root: string | null;
  spans: Span[];
};
export type RuntimeRow = Invocation & {
  deploymentId: string;
  environment: DeploymentEnvironment;
  branch: string;
  commit: string;
  host: string | null;
  traceId: string | null;
  count: number;
  message: string;
};
export type RuntimeDetail = Omit<RuntimeRow, "count" | "message"> & {
  parent: string | null;
  init: number | null;
  invocation: number | null;
  memory: number | null;
  capacity: number | null;
  truncated: boolean;
  logs: { level: string; message: string; offset: number; span?: string }[];
  linked: (Invocation & { parent: string | null })[];
};
export type Metrics = {
  total: number;
  failed: number;
  timeout: number;
  clientErrors: number;
  invocations: number;
  timed: number;
  p50: number | null;
  p95: number | null;
  memory: number | null;
  capacity: number | null;
  cold: number;
  compute: number;
};
export type Stats = {
  start: number;
  interval: number;
  totals: Metrics;
  series: (Metrics & { bucket: number })[];
};
export type RuntimePage = { rows: RuntimeRow[]; next: string | null; stats: Stats | null };

export type CdnMetrics = { state: "unconfigured" } | {
  state: "ready";
  start: number;
  end: number;
  reported: boolean;
  total: number;
  series: { timestamp: number; total: number }[];
};

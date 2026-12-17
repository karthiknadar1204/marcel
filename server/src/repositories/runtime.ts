import { and, desc, eq, getTableColumns, gte, isNotNull, lt, sql } from 'drizzle-orm';
import { db } from '../config/db';
import { deployments as d, productionRoutes, projects, requests as r } from '../models';
import type { MetricsQuery, RecordsQuery, RuntimeQuery } from '../validators/runtime';
import { cutoff } from './runtime-ingest';

const duration = r.duration;
const failed = sql`(${r.failure} is not null or ${r.status} >= 500)`;
const owned = (userId: string, id: string) => and(eq(r.projectId, id), eq(projects.userId, userId), gte(r.startedAt, cutoff));
const release = { environment: d.environment, commit: d.commitSha, branch: d.branch };
const source = and(eq(d.id, r.deploymentId), eq(d.projectId, r.projectId));

function filters(query: RuntimeQuery | RecordsQuery | MetricsQuery) {
  const { q, status, level, environment, deployment, method, path, minimum } = query;
  const statusFilter = status === 'failed' ? failed : status === 'timeout' ? eq(r.failure, 'timeout')
    : status && !status.endsWith('xx') ? eq(r.status, Number(status))
    : status ? sql`${r.status} / 100 = ${Number(status[0])}` : undefined;
  return and(
    environment && eq(d.environment, environment),
    deployment ? eq(r.deploymentId, deployment) : undefined,
    method ? eq(r.method, method) : undefined,
    path ? eq(r.path, path) : undefined,
    'traced' in query && query.traced ? isNotNull(r.traceId) : undefined,
    'trace' in query && query.trace ? eq(r.traceId, query.trace) : undefined,
    minimum ? gte(duration, minimum) : undefined,
    statusFilter,
    level && sql`${r.logs} @> ${JSON.stringify([{ level }])}::jsonb`,
    q ? sql`strpos(lower(concat_ws(' ', ${r.path}, ${r.host}, ${r.requestId}, ${r.traceId}, ${r.method}, ${r.status},
      ${r.failure}, ${d.branch}, ${d.commitSha}, ${r.logs}::text, ${r.spans}::text)), lower(${q})) > 0` : undefined,
  );
}

export async function runtimeDistribution(user: string, id: string) {
  const [project] = await db.select({ host: productionRoutes.host }).from(projects)
    .leftJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
    .where(and(eq(projects.id, id), eq(projects.userId, user)));
  return project;
}

export async function requestDetails(user: string, id: string, request: string) {
  const [selected] = await db.select({ ...getTableColumns(r), ...release }).from(r)
    .innerJoin(d, source).innerJoin(projects, eq(projects.id, r.projectId))
    .where(and(owned(user, id), eq(r.requestId, request)));
  if (!selected) return;
  const linked = selected.traceId ? await db.select({
    requestId: r.requestId, parent: r.parent, root: r.root, path: r.path, method: r.method, duration,
    status: r.status, startedAt: r.startedAt, spans: r.spans, failure: r.failure,
  }).from(r).innerJoin(projects, eq(projects.id, r.projectId))
    .where(and(owned(user, id), eq(r.traceId, selected.traceId), sql`${r.requestId} <> ${request}`))
    .orderBy(r.startedAt).limit(25) : [];
  return { ...selected, linked };
}

function runtimeWindow(user: string, id: string, query: RuntimeQuery | RecordsQuery | MetricsQuery, end: number) {
  const interval = Number(query.range) * 60000;
  const start = end - interval;
  const where = and(owned(user, id), gte(r.startedAt, new Date(start)), lt(r.startedAt, new Date(end)), filters(query));
  return { where, start, interval };
}

function beforeCursor(value: string | undefined) {
  const cursor = value?.split(':');
  return cursor ? sql`(${r.startedAt}, ${r.requestId}) < (${new Date(Number(cursor[0])).toISOString()}::timestamptz, ${cursor[1]}::uuid)` : undefined;
}

export async function runtimePage(user: string, id: string, query: RuntimeQuery) {
  const { where, start, interval } = runtimeWindow(user, id, query, Date.now());
  const before = beforeCursor(query.cursor);
  const rows = await db.select({
    ...release, requestId: r.requestId, deploymentId: r.deploymentId, startedAt: r.startedAt, method: r.method,
    path: r.path, host: r.host, status: r.status, duration, traceId: r.traceId, failure: r.failure, root: r.root,
    spans: query.traced ? r.spans : sql`'[]'::jsonb`,
    message: sql<string>`split_part(coalesce((select entry->>'message' from jsonb_array_elements(${r.logs}) entry
      order by (entry->>'level' = 'error') desc limit 1), ''), chr(10), 1)`,
    count: sql<number>`jsonb_array_length(${r.logs})`,
  }).from(r).innerJoin(d, source).innerJoin(projects, eq(projects.id, r.projectId))
    .where(and(where, before)).orderBy(desc(r.startedAt), desc(r.requestId)).limit(51);
  const page = rows.slice(0, 50);
  const last = page.at(-1);
  const next = last && rows.length > 50 ? last.startedAt.getTime() + ':' + last.requestId : null;
  const stats = query.cursor ? null : await requestMetrics(where, start, interval);
  return { rows: page, next, stats };
}

async function requestMetrics(where: ReturnType<typeof and>, start: number, interval: number) {
  const bucket = sql<number>`floor((extract(epoch from ${r.startedAt}) * 1000 - ${start}) / ${interval / 60})::int`;
  const result = await db.select({ bucket, ...measurements }).from(r)
    .innerJoin(d, source).innerJoin(projects, eq(projects.id, r.projectId))
    .where(where).groupBy(sql`grouping sets ((1), ())`);
  return { start, interval, totals: result.find(row => row.bucket == null), series: result.filter(row => row.bucket != null) };
}

const measurements = {
  total: sql<number>`count(*)::int`,
  failed: sql<number>`count(*) filter (where ${failed})::int`,
  timeout: sql<number>`count(*) filter (where ${r.failure} = 'timeout')::int`,
  clientErrors: sql<number>`count(*) filter (where ${r.status} between 400 and 499)::int`,
  invocations: sql<number>`count(${r.invocation})::int`,
  timed: sql<number>`count(${duration})::int`,
  p50: sql<number | null>`percentile_cont(0.5) within group (order by ${duration})`,
  p95: sql<number | null>`percentile_cont(0.95) within group (order by ${duration})`,
  memory: sql<number | null>`max(${r.memory})`, capacity: sql<number | null>`max(${r.capacity})`,
  cold: sql<number>`count(${r.init})::int`,
  compute: sql<number>`coalesce(sum(${r.invocation}), 0)`,
};

export async function runtimeRecords(user: string, id: string, query: RecordsQuery, traces: boolean) {
  const { where } = runtimeWindow(user, id, query, Date.now());
  const rows = await db.select({
    ...release, requestId: r.requestId, deploymentId: r.deploymentId, startedAt: r.startedAt,
    method: r.method, path: r.path, host: r.host, status: r.status, duration, failure: r.failure,
    traceId: r.traceId, root: r.root, truncated: r.truncated,
    spanCount: sql<number>`jsonb_array_length(${r.spans})`,
    logs: traces ? sql<never[]>`'[]'::jsonb` : r.logs,
  }).from(r).innerJoin(d, source).innerJoin(projects, eq(projects.id, r.projectId))
    .where(and(where, beforeCursor(query.cursor), traces ? isNotNull(r.traceId) : undefined))
    .orderBy(desc(r.startedAt), desc(r.requestId)).limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const next = last && rows.length > query.limit ? last.startedAt.getTime() + ':' + last.requestId : null;
  if (query.level) {
    for (const row of page) row.logs = row.logs.filter(entry => entry.level === query.level);
  }
  return { rows: page, next };
}

export async function runtimeMetrics(user: string, id: string, query: MetricsQuery, end: number) {
  const { where, start, interval } = runtimeWindow(user, id, query, end);
  const [stats, routes] = await Promise.all([
    requestMetrics(where, start, interval),
    query.routes ? db.select({ method: r.method, path: r.path, ...measurements }).from(r)
      .innerJoin(d, source).innerJoin(projects, eq(projects.id, r.projectId))
      .where(where).groupBy(r.method, r.path).orderBy(desc(measurements.total), r.method, r.path).limit(20) : undefined,
  ]);
  return { ...stats, routes };
}

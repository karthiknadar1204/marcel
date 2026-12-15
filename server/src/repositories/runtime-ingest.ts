import { and, eq, lt, sql } from 'drizzle-orm';
import { db } from '../config/db';
import { deployments, requests } from '../models';
import { collectInvocations, runtimeSource, type RuntimeEvent } from '../services/runtime-events';

export const cutoff = sql`now() - interval '7 days'`;

export function expireRequests() {
  return db.delete(requests).where(lt(requests.startedAt, cutoff));
}

export async function receiveRuntime(stream: string, events: RuntimeEvent[]) {
  const source = runtimeSource(stream);
  if (!source) return;
  const { projectId, version } = source;
  const [release] = await db.select({ id: deployments.id }).from(deployments)
    .where(and(eq(deployments.projectId, projectId), eq(deployments.runtimeVersion, version))).limit(1);
  if (!release) return;
  const rows = collectInvocations(events, release.id).map(row => ({ ...row, projectId, deploymentId: release.id }));
  for (let i = 0; i < rows.length; i += 100) {
    await db.insert(requests).values(rows.slice(i, i + 100)).onConflictDoUpdate({
      target: [requests.projectId, requests.requestId],
      setWhere: eq(requests.deploymentId, release.id),
      set: {
        startedAt: sql`case when excluded.trace_id is not null then excluded.started_at else least(excluded.started_at, ${requests.startedAt}) end`,
        method: sql`coalesce(excluded.method, ${requests.method})`,
        path: sql`coalesce(excluded.path, ${requests.path})`,
        host: sql`coalesce(excluded.host, ${requests.host})`,
        status: sql`coalesce(excluded.status, ${requests.status})`,
        traceId: sql`coalesce(excluded.trace_id, ${requests.traceId})`,
        root: sql`coalesce(excluded.root_span, ${requests.root})`,
        parent: sql`coalesce(excluded.parent_span, ${requests.parent})`,
        duration: sql`coalesce(excluded.duration_ms, ${requests.duration})`,
        invocation: sql`coalesce(excluded.invocation_ms, ${requests.invocation})`,
        init: sql`coalesce(excluded.init_ms, ${requests.init})`,
        memory: sql`coalesce(excluded.memory_mb, ${requests.memory})`,
        capacity: sql`coalesce(excluded.capacity_mb, ${requests.capacity})`,
        failure: sql`coalesce(excluded.failure, ${requests.failure})`,
        logs: sql`case when excluded.duration_ms is not null then excluded.logs else ${requests.logs} end`,
        spans: sql`case when excluded.duration_ms is not null then excluded.spans else ${requests.spans} end`,
        truncated: sql`excluded.truncated or ${requests.truncated}`,
      },
    }).returning({ notice: sql`pg_notify('marcel_' || replace(${requests.projectId}::text, '-', ''), '')` });
  }
}

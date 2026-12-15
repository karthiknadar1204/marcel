import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { db } from '../config/db';
import { deployments, productionReleases, productionRoutes, projects, requests } from '../models';
import { productionOrigin } from '../integrations/aws/runtime';
import { switchProduction } from '../repositories/production';
import type { BuildSettings } from '../validators/build';

type Policy = NonNullable<BuildSettings['rollback']>;
type Minute = { total: number; errors: number };

export function rollbackReason(policy: Policy, buckets: Minute[]) {
  if (buckets.length !== policy.minutes) return null;
  const total = buckets.reduce((count, row) => count + row.total, 0);
  if (total < policy.minimum || buckets.some(row => row.total === 0 || row.errors * 100 < policy.threshold * row.total)) return null;
  const failed = buckets.reduce((count, row) => count + row.errors, 0);
  return failed + ' of ' + total + ' requests failed. Error rate reached ' + policy.threshold + '% for ' + policy.minutes + ' consecutive minutes.';
}

export async function evaluateRelease(projectId: string, currentId: string, host: string, checkedAt: Date) {
  return db.transaction(async tx => {
    const [current] = await tx.select({ route: productionRoutes, settings: projects.buildSettings })
      .from(productionRoutes).innerJoin(projects, eq(projects.id, productionRoutes.projectId))
      .where(and(eq(productionRoutes.projectId, projectId), eq(productionRoutes.currentId, currentId),
        eq(productionRoutes.autoAssign, true), isNull(productionRoutes.pendingId))).for('update');
    const policy = current?.settings?.rollback;
    if (!policy) return;
    const [release] = await tx.select().from(productionReleases).where(eq(productionReleases.projectId, projectId))
      .orderBy(desc(productionReleases.revision)).limit(1);
    if (!release?.previousId || release.deploymentId !== currentId) return;
    if (release.action !== 'deploy' && release.action !== 'promote') return;
    if (checkedAt.getTime() - release.createdAt.getTime() >= 30 * 60_000) return;
    const [target] = await tx.select({ id: deployments.id }).from(deployments).where(and(
      eq(deployments.projectId, projectId), eq(deployments.id, release.previousId),
      eq(deployments.environment, 'production'), eq(deployments.status, 'ready'),
    ));
    if (!target || target.id === currentId) return;
    const end = sql`date_trunc('minute', ${checkedAt.toISOString()}::timestamptz - interval '30 seconds')`;
    const rows = await tx.select({
      total: sql<number>`count(*)::int`,
      errors: sql<number>`count(*) filter (where ${requests.status} >= 500 or ${requests.failure} is not null)::int`,
    }).from(requests).where(and(eq(requests.projectId, projectId), eq(requests.deploymentId, currentId),
      eq(requests.host, host), isNotNull(requests.invocation),
      sql`${requests.startedAt} >= ${end} - make_interval(mins => ${policy.minutes})`,
      sql`${requests.startedAt} >= ${release.createdAt.toISOString()}::timestamptz and ${requests.startedAt} < ${end}`,
    )).groupBy(sql`date_trunc('minute', ${requests.startedAt})`);
    const reason = rollbackReason(policy, rows);
    if (!reason) return;
    await switchProduction(tx, current.route, 'rollback', target.id, null, reason);
  });
}

export async function monitorReleases() {
  const candidates = await db.select({ id: projects.id, current: productionRoutes.currentId })
    .from(projects).innerJoin(productionRoutes, eq(projects.id, productionRoutes.projectId))
    .where(and(eq(productionRoutes.autoAssign, true), isNull(productionRoutes.pendingId),
      sql`${projects.buildSettings}->>'rollback' is not null`,
      sql`exists (select 1 from ${productionReleases} r where r.project_id = ${projects.id}
        and r.deployment_id = ${productionRoutes.currentId} and r.previous_id is not null
        and r.action in ('deploy', 'promote') and r.created_at > now() - interval '30 minutes')`));
  for (const project of candidates) {
    if (!project.current) continue;
    try {
      await evaluateRelease(project.id, project.current, await productionOrigin(project.id), new Date());
    } catch {
      console.error('Could not evaluate release', project.id);
    }
  }
}

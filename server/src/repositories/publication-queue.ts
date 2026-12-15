import { recordEvent } from './deployment-events';
import { and, eq, isNotNull, lte, or, sql } from 'drizzle-orm';
import { leaseExpiry, ownsJob, type BuildLease } from './build-queue';
import { db } from '../config/db';
import { branchRoutes, buildJobs, deployments, projects } from '../models';
import { branchAlias, routeVersion } from '../integrations/aws/runtime';
import { previewHost } from '../config/preview';
import { assignPublished, clearPending } from './production';

export function claimPublication(id: string | null) {
  return db.transaction(async tx => {
    const [job] = await tx.select({
      deploymentId: deployments.id, host: deployments.previewHost, project: projects.name,
      projectId: projects.id, variables: buildJobs.variables,
      settings: deployments.buildSettings, artifact: buildJobs.artifact, attempts: buildJobs.attempts, outputDirectory: deployments.outputDirectory,
    }).from(deployments)
      .innerJoin(buildJobs, eq(deployments.id, buildJobs.deploymentId))
      .innerJoin(projects, eq(deployments.projectId, projects.id))
      .where(and(
        id ? eq(deployments.id, id) : undefined, eq(deployments.status, 'publishing'), isNotNull(buildJobs.artifact),
        or(eq(buildJobs.status, 'succeeded'),
          and(eq(buildJobs.status, 'running'), lte(buildJobs.leaseExpiresAt, sql`now()`))),
      )).orderBy(deployments.createdAt, deployments.id).limit(1).for('update', { skipLocked: true });
    if (!job?.artifact) return null;
    const { deploymentId, artifact, attempts, outputDirectory } = job;
    const host = job.host ?? previewHost(job.project, deploymentId);
    const leaseToken = crypto.randomUUID();
    if (!job.host) {
      await tx.update(deployments).set({ previewHost: host }).where(eq(deployments.id, deploymentId));
    }
    await tx.update(buildJobs).set({
      status: 'running', leaseToken, leaseExpiresAt: leaseExpiry, updatedAt: sql`now()`,
    }).where(eq(buildJobs.deploymentId, deploymentId));
    return { deploymentId, settings: job.settings, projectId: job.projectId, variables: job.variables, host, leaseToken, artifact, attempts, outputDirectory };
  });
}

export type Publication = NonNullable<Awaited<ReturnType<typeof claimPublication>>>;

export async function registerRuntime(job: Publication, version: string) {
  const [row] = await db.update(deployments).set({ runtimeVersion: version })
    .where(and(eq(deployments.id, job.deploymentId), eq(deployments.status, 'publishing'),
      sql`exists (select 1 from ${buildJobs} where ${ownsJob(job)})`))
    .returning({ id: deployments.id });
  if (!row) throw new Error('Publication lease expired.');
}

export function finishPublication(lease: BuildLease, error: string | null, site?: { host: string; version: string } | null) {
  const { deploymentId } = lease;
  const status = error ? 'failed' : 'ready';
  return db.transaction(async tx => {
    const [deployment] = await tx.select({
      projectId: deployments.projectId, environment: deployments.environment, promotedFromId: deployments.promotedFromId,
    }).from(deployments)
      .where(and(eq(deployments.id, deploymentId), eq(deployments.status, 'publishing'))).for('update');
    if (!deployment) return false;
    const [job] = await tx.update(buildJobs).set({
      status: error ? 'failed' : 'succeeded', leaseToken: null, leaseExpiresAt: null,
      updatedAt: sql`now()`, lastError: error, variables: [],
    }).where(ownsJob(lease)).returning({ id: buildJobs.deploymentId });
    if (!job) return false;
    await tx.update(deployments).set({
      status, failureReason: error, finishedAt: sql`now()`, previewHost: site?.host, runtimeVersion: site?.version,
    }).where(eq(deployments.id, deploymentId));
    await recordEvent(tx, { deploymentId, status, message: error ?? 'Preview is ready.' });
    if (deployment.environment === 'production') {
      if (error) await clearPending(tx, deployment.projectId, deploymentId);
      else await assignPublished(tx, deployment.projectId, deploymentId, !!deployment.promotedFromId);
    } else if (site && !error) {
      const match = and(eq(branchRoutes.projectId, deployment.projectId), eq(branchRoutes.deploymentId, deploymentId));
      const [route] = await tx.select().from(branchRoutes).where(match).for('update');
      if (route) {
        const host = await routeVersion(deployment.projectId, branchAlias(route.branch), site.version);
        await tx.update(branchRoutes).set({ host }).where(match);
      }
    }
    return true;
  });
}

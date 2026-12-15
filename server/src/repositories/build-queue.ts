import { recordEvent, notifyDeployment } from './deployment-events';
import { and, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { clearPending } from './production';
import { buildJobs, deploymentEvents, deployments } from '../models';

export const leaseSeconds = 60;
export const leaseExpiry = sql`now() + make_interval(secs => ${leaseSeconds})`;
const leaseFields = {
  deploymentId: buildJobs.deploymentId,
  leaseToken: sql<string>`${buildJobs.leaseToken}`.as('lease_token'),
};

export async function claimBuildJob(source: 'queued' | 'expired', selection?: { id: string; tx: Transaction }) {
  const queued = source === 'queued';
  const due = queued ? buildJobs.availableAt : buildJobs.leaseExpiresAt;
  const candidate = db.$with('candidate').as(
    db.select({ id: deployments.id }).from(buildJobs)
      .innerJoin(deployments, eq(deployments.id, buildJobs.deploymentId))
      .where(and(
        selection && eq(buildJobs.deploymentId, selection.id),
        eq(buildJobs.status, queued ? 'queued' : 'running'),
        eq(deployments.status, queued ? 'queued' : 'preparing'),
        lte(due, sql`now()`),
      ))
      .orderBy(due, buildJobs.deploymentId).limit(1).for('update', { skipLocked: true }),
  );

  const claimed = db.$with('claimed').as(
    db.update(buildJobs).set({
      status: 'running', attempts: sql`${buildJobs.attempts} + 1`,
      leaseToken: sql`gen_random_uuid()`, leaseExpiresAt: leaseExpiry, updatedAt: sql`now()`,
    }).from(candidate).where(eq(buildJobs.deploymentId, candidate.id))
      .returning({ ...leaseFields, attempts: buildJobs.attempts }),
  );

  const preparing = db.$with('preparing').as(
    db.update(deployments).set({ status: 'preparing', startedAt: sql`now()` })
      .from(claimed).where(and(eq(deployments.id, claimed.deploymentId), eq(deployments.status, 'queued')))
      .returning({ id: deployments.id, status: deployments.status }),
  );
  const recorded = db.$with('recorded').as(
    db.insert(deploymentEvents).select(db.select({ deploymentId: preparing.id, status: preparing.status }).from(preparing)).returning({ notice: notifyDeployment }),
  );

  const jobs = await (selection?.tx ?? db).with(candidate, claimed, preparing, recorded).select({
    deploymentId: claimed.deploymentId, leaseToken: claimed.leaseToken, attempts: claimed.attempts,
    projectId: deployments.projectId, repositoryId: deployments.repositoryId, githubInstallationId: deployments.githubInstallationId,
    commitSha: deployments.commitSha, root: deployments.root,
  }).from(claimed).innerJoin(deployments, eq(deployments.id, claimed.deploymentId));
  return jobs.at(0) ?? null;
}

export type ClaimedBuild = NonNullable<Awaited<ReturnType<typeof claimBuildJob>>>;
export type BuildLease = Pick<ClaimedBuild, 'deploymentId' | 'leaseToken'>;

export function ownsJob(lease: BuildLease) {
  return and(
    eq(buildJobs.deploymentId, lease.deploymentId), eq(buildJobs.leaseToken, lease.leaseToken),
    eq(buildJobs.status, 'running'), gt(buildJobs.leaseExpiresAt, sql`clock_timestamp()`),
  );
}

export async function renewBuildLease(lease: BuildLease) {
  const rows = await db.update(buildJobs).set({ leaseExpiresAt: leaseExpiry, updatedAt: sql`now()` })
    .from(deployments).where(and(ownsJob(lease), eq(buildJobs.deploymentId, deployments.id), inArray(deployments.status, ['preparing', 'building', 'publishing'])))
    .returning({ id: buildJobs.deploymentId });
  return rows.length === 1;
}

type PreparationResult = { status: 'prepared'; files: number } | { status: 'failed'; reason: string };

export function finishPreparation(lease: BuildLease, result: PreparationResult) {
  const { deploymentId } = lease;
  return db.transaction(async tx => {
    const [deployment] = await tx.select({ projectId: deployments.projectId, environment: deployments.environment }).from(deployments)
      .where(and(eq(deployments.id, deploymentId), eq(deployments.status, 'preparing'))).for('update');
    if (!deployment) return false;
    const [job] = await tx.update(buildJobs).set({
      status: result.status, leaseToken: null, leaseExpiresAt: null, updatedAt: sql`now()`,
      lastError: result.status === 'failed' ? result.reason : null,
      variables: result.status === 'failed' ? [] : undefined,
    }).where(ownsJob(lease)).returning({ id: buildJobs.deploymentId });
    if (!job) return false;
    if (result.status === 'failed') {
      if (deployment.environment === 'production') await clearPending(tx, deployment.projectId, deploymentId);
      await tx.update(deployments).set({ status: 'failed', finishedAt: sql`now()`, failureReason: result.reason })
        .where(eq(deployments.id, deploymentId));
    }
    await recordEvent(tx, {
      deploymentId, status: result.status === 'failed' ? 'failed' : 'preparing',
      message: result.status === 'failed' ? result.reason : `Prepared ${result.files} source files.`,
    });
    return true;
  });
}

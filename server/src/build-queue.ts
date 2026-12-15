import { and, eq, gt, lte, or, sql } from 'drizzle-orm';
import { db } from './config/db';
import { buildJobs, deploymentEvents, deployments } from './config/schema';

export const leaseSeconds = 60;
const leaseExpiry = sql`now() + make_interval(secs => ${leaseSeconds})`;
const leaseFields = {
  deploymentId: buildJobs.deploymentId,
  leaseToken: sql<string>`${buildJobs.leaseToken}`.as('lease_token'),
};

export async function claimBuildJob(source: 'queued' | 'expired') {
  const queued = source === 'queued';
  const due = queued ? buildJobs.availableAt : buildJobs.leaseExpiresAt;
  const candidate = db.$with('candidate').as(
    db.select({ id: deployments.id }).from(buildJobs)
      .innerJoin(deployments, eq(deployments.id, buildJobs.deploymentId))
      .where(and(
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
    db.insert(deploymentEvents).select(db.select({ deploymentId: preparing.id, status: preparing.status }).from(preparing)),
  );

  const jobs = await db.with(candidate, claimed, preparing, recorded).select().from(claimed);
  return jobs.at(0) ?? null;
}

export type BuildLease = { deploymentId: string; leaseToken: string };

export async function renewBuildLeases(leases: BuildLease[]) {
  if (!leases.length) return [];
  return db.update(buildJobs).set({ leaseExpiresAt: leaseExpiry, updatedAt: sql`now()` })
    .from(deployments).where(and(
      eq(buildJobs.deploymentId, deployments.id), eq(deployments.status, 'preparing'),
      eq(buildJobs.status, 'running'), gt(buildJobs.leaseExpiresAt, sql`now()`),
      or(...leases.map(lease => and(
        eq(buildJobs.deploymentId, lease.deploymentId), eq(buildJobs.leaseToken, lease.leaseToken),
      ))),
    )).returning(leaseFields);
}

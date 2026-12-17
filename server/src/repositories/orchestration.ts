import { and, eq, inArray, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { buildJobs, deployments, projects } from '../models';
import { claimBuildJob } from './build-queue';

const busy = inArray(deployments.status, ['preparing', 'building', 'publishing']);
const slots = 2;

async function activeOwners(store: Transaction | typeof db) {
  const active = await store.select({ owner: projects.userId }).from(deployments)
    .innerJoin(projects, eq(projects.id, deployments.projectId)).where(busy).limit(slots);
  return active.map(row => row.owner);
}

export function reserveBuild(id: string) {
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('marcel.build.slots'))`);
    const [candidate] = await tx.select({ owner: projects.userId, status: deployments.status })
      .from(deployments).innerJoin(projects, eq(projects.id, deployments.projectId))
      .where(eq(deployments.id, id));
    if (!candidate) return null;
    if (candidate.status === 'preparing') return claimBuildJob('expired', { tx, id });
    if (candidate.status !== 'queued') return null;
    const active = await activeOwners(tx);
    if (active.length >= slots || active.includes(candidate.owner)) return null;
    return claimBuildJob('queued', { tx, id });
  });
}

export async function waitingBuilds() {
  const active = await activeOwners(db);
  if (active.length >= slots) return [];

  const oldest = db.selectDistinctOn([projects.userId], {
    id: buildJobs.deploymentId, availableAt: buildJobs.availableAt,
  }).from(buildJobs)
    .innerJoin(deployments, eq(deployments.id, buildJobs.deploymentId))
    .innerJoin(projects, eq(projects.id, deployments.projectId))
    .where(and(
      eq(buildJobs.status, 'queued'), eq(deployments.status, 'queued'),
      lte(buildJobs.availableAt, sql`now()`), notInArray(projects.userId, active),
    ))
    .orderBy(projects.userId, buildJobs.availableAt, buildJobs.deploymentId)
    .as('oldest_per_workspace');

  return db.select({ id: oldest.id }).from(oldest)
    .orderBy(oldest.availableAt, oldest.id).limit(slots - active.length);
}

export function interruptedBuilds() {
  return db.select({ id: deployments.id, status: deployments.status, task: buildJobs.taskArn })
    .from(buildJobs).innerJoin(deployments, eq(deployments.id, buildJobs.deploymentId))
    .where(and(busy, or(
      lte(buildJobs.leaseExpiresAt, sql`now()`),
      and(isNull(buildJobs.leaseToken), lte(buildJobs.updatedAt, sql`now() - interval '1 minute'`)),
      and(eq(deployments.status, 'building'), lte(buildJobs.buildStartedAt, sql`now() - interval '3 minutes'`)),
    ))).limit(10);
}

export async function taskBuild(taskArn: string) {
  const [row] = await db.select({
    deploymentId: buildJobs.deploymentId, attempts: buildJobs.attempts, leaseToken: buildJobs.leaseToken,
    settings: deployments.buildSettings, startedAt: buildJobs.buildStartedAt, outputDirectory: deployments.outputDirectory, status: deployments.status,
  }).from(buildJobs).innerJoin(deployments, eq(deployments.id, buildJobs.deploymentId))
    .where(eq(buildJobs.taskArn, taskArn));
  return row;
}

export async function unreportedBuilds() {
  return db.select({ id: deployments.id }).from(deployments).where(and(
    inArray(deployments.trigger, ['push', 'pull_request']),
    sql`${deployments.reportedStatus} is distinct from ${deployments.status}`,
  )).orderBy(deployments.createdAt).limit(10);
}

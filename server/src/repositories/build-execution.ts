import { buildMessages } from './deployment';
import { recordEvent } from './deployment-events';
import { and, eq, lte, or, sql } from 'drizzle-orm';
import { leaseExpiry, ownsJob, type BuildLease } from './build-queue';
import { db } from '../config/db';
import { clearPending } from './production';
import { buildJobs, deployments, projects, user, type BuildArtifact } from '../models';

export const buildStartMessage = 'Starting isolated build.';

export function claimExecution(id: string | null, launchOnly?: boolean) {
  return db.transaction(async tx => {
    const [job] = await tx.select({
      deploymentId: deployments.id, projectId: deployments.projectId,
      repositoryId: deployments.repositoryId, githubInstallationId: deployments.githubInstallationId, commitSha: deployments.commitSha,
      environment: deployments.environment, branch: deployments.branch, settings: deployments.buildSettings,
      root: deployments.root, installCommand: deployments.installCommand, buildCommand: deployments.buildCommand,
      outputDirectory: deployments.outputDirectory, attempts: buildJobs.attempts, variables: buildJobs.variables,
      taskArn: buildJobs.taskArn, buildStartedAt: buildJobs.buildStartedAt,
    }).from(buildJobs)
      .innerJoin(deployments, eq(deployments.id, buildJobs.deploymentId))
      .innerJoin(projects, eq(projects.id, deployments.projectId))
      .innerJoin(user, eq(user.id, projects.userId))
      .where(and(id ? eq(deployments.id, id) : undefined, launchOnly ? sql`${buildJobs.taskArn} is null` : undefined, or(
        and(eq(buildJobs.status, 'running'), eq(deployments.status, 'building'), lte(buildJobs.leaseExpiresAt, sql`now()`)),
        and(eq(buildJobs.status, 'prepared'), eq(deployments.status, 'preparing'), sql`not exists (
          select 1 from deployments active join projects owner on active.project_id = owner.id
          where owner.user_id = ${user.id} and active.status = 'building'
        )`),
      ))).orderBy(buildJobs.updatedAt, buildJobs.deploymentId).limit(1).for('update', { skipLocked: true });
    if (!job) return null;
    const { deploymentId } = job;
    const leaseToken = crypto.randomUUID();
    const [claimed] = await tx.update(buildJobs).set({
      status: 'running', leaseToken, leaseExpiresAt: leaseExpiry, updatedAt: sql`now()`,
      buildStartedAt: sql`coalesce(${buildJobs.buildStartedAt}, now())`,
    }).where(eq(buildJobs.deploymentId, deploymentId)).returning({ startedAt: buildJobs.buildStartedAt });
    if (!job.buildStartedAt) {
      await tx.update(deployments).set({ status: 'building' }).where(eq(deployments.id, deploymentId));
      await recordEvent(tx, { deploymentId, status: 'building', message: buildStartMessage });
    }
    return { ...job, leaseToken, buildStartedAt: claimed.startedAt! };
  });
}

export type Execution = NonNullable<Awaited<ReturnType<typeof claimExecution>>>;

export async function recordTask(lease: BuildLease, taskArn: string, deadline?: Date) {
  const rows = await db.update(buildJobs).set({ taskArn, leaseExpiresAt: deadline, updatedAt: sql`now()` })
    .where(ownsJob(lease)).returning({ id: buildJobs.deploymentId });
  return rows.length === 1;
}

export function finishExecution(lease: BuildLease, result: { artifact: BuildArtifact } | { error: string }) {
  const { deploymentId } = lease;
  const success = 'artifact' in result;
  const status = success ? 'publishing' : 'failed';
  const reason = success ? null : result.error;
  return db.transaction(async tx => {
    const [deployment] = await tx.select({ projectId: deployments.projectId, environment: deployments.environment }).from(deployments)
      .where(and(eq(deployments.id, deploymentId), eq(deployments.status, 'building'))).for('update');
    if (!deployment) return false;
    const [updated] = await tx.update(buildJobs).set({
      status: success ? 'succeeded' : 'failed', artifact: success ? result.artifact : null,
      leaseToken: null, leaseExpiresAt: null, lastError: reason, variables: success && result.artifact.key.endsWith('.zip') ? undefined : [],
      buildFinishedAt: sql`now()`, updatedAt: sql`now()`,
    }).where(ownsJob(lease)).returning({ id: buildJobs.deploymentId });
    if (!updated) return false;
    await tx.update(deployments).set({ status, failureReason: reason, finishedAt: success ? null : sql`now()` })
      .where(eq(deployments.id, deploymentId));
    if (!success && deployment.environment === 'production') await clearPending(tx, deployment.projectId, deploymentId);
    await recordEvent(tx, {
      deploymentId, status, message: reason ?? 'Build succeeded. Output staged for publishing.',
    });
    return true;
  });
}

export async function recordBuildLog(lease: BuildLease, output: string) {
  await db.transaction(async tx => {
    const [job] = await tx.select({ deploymentId: buildJobs.deploymentId }).from(buildJobs)
      .where(ownsJob(lease)).for('update');
    if (!job) return;
    const saved = await buildMessages(job.deploymentId, tx);
    if (!output.startsWith(saved + '\n')) return;
    const message = output.slice(saved.length + 1);
    if (message) await recordEvent(tx, { ...job, status: 'building', message });
  });
}

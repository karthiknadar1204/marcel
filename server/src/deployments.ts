import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { db } from './config/db';
import { buildJobs, deploymentEnvironment, deploymentEvents, deployments, productionReleases, projects, projectVariables } from './config/schema';
import { lockRoute, productionState, scheduleProduction, type Transaction } from './production';
import { sha } from './github-source';
import { previewUrl } from './preview-host';

export const deploymentRequest = z.strictObject({
  requestId: z.uuid(),
  environment: z.enum(deploymentEnvironment.enumValues),
  commitSha: sha,
  projectUpdatedAt: z.iso.datetime(),
  stageOnly: z.literal(true).optional(),
}).refine(input => !input.stageOnly || input.environment === 'production');

const summary = {
  id: deployments.id, status: deployments.status, environment: deployments.environment,
  branch: deployments.branch, commitSha: deployments.commitSha, commitMessage: deployments.commitMessage,
  createdAt: deployments.createdAt,
};

export async function enqueueBuild(tx: Transaction, input: typeof deployments.$inferInsert) {
  const [deployment] = await tx.insert(deployments).values(input).returning(summary);
  await tx.insert(deploymentEvents).values({ deploymentId: deployment.id, status: deployment.status });
  const variables = await tx.select({ key: projectVariables.key, encryptedValue: projectVariables.encryptedValue })
    .from(projectVariables).where(and(eq(projectVariables.projectId, input.projectId),
      inArray(projectVariables.target, ['both', deployment.environment]))).orderBy(projectVariables.target);
  await tx.insert(buildJobs).values({ deploymentId: deployment.id, variables });
  return deployment;
}

export function queueDeployment(userId: string, projectId: string, input: z.infer<typeof deploymentRequest>) {
  return db.transaction(async tx => {
    const [project] = await tx.select().from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId))).for('update');
    if (!project) throw new HTTPException(404, { message: 'Project not found.' });

    const { requestId, environment } = input;
    const [existing] = await tx.select(summary).from(deployments)
      .where(and(eq(deployments.projectId, projectId), eq(deployments.requestId, requestId)));
    if (existing) {
      if (existing.commitSha !== input.commitSha || existing.environment !== environment) {
        throw new HTTPException(409, { message: 'That request was used for a different deployment.' });
      }
      return { deployment: existing, created: false };
    }

    const { source, repository, repositoryId, githubInstallationId, root } = project;
    if (!source) throw new HTTPException(409, { message: 'Select a commit in Edit setup before deploying.' });
    if (source.sha !== input.commitSha || project.updatedAt.toISOString() !== input.projectUpdatedAt) {
      throw new HTTPException(409, { message: 'Project settings changed. Reload and review them before deploying.' });
    }
    const deployment = await enqueueBuild(tx, {
      projectId, requestId, environment, trigger: 'manual', repository, repositoryId, githubInstallationId, root,
      branch: source.branch, commitSha: source.sha, commitMessage: source.message,
      commitAuthor: source.author, commitDate: source.date ? new Date(source.date) : null,
      framework: source.framework, packageManager: source.packageManager, installCommand: source.installCommand,
      buildCommand: source.buildCommand, outputDirectory: source.outputDirectory,
    });
    if (environment === 'production') {
      const route = await lockRoute(tx, project);
      if (route.autoAssign && !input.stageOnly) await scheduleProduction(tx, route, deployment.id);
    }
    return { deployment, created: true };
  });
}

export function recentDeployments(projectId: string, limit: number, offset: number) {
  return db.select(summary).from(deployments).where(eq(deployments.projectId, projectId))
    .orderBy(desc(deployments.createdAt), desc(deployments.id)).limit(limit).offset(offset);
}

export function latestForProject(limit: number) {
  return db.select({
    id: deployments.id, environment: deployments.environment, status: deployments.status, createdAt: deployments.createdAt,
  }).from(deployments).where(eq(deployments.projectId, projects.id))
    .orderBy(desc(deployments.createdAt), desc(deployments.id)).limit(limit).as('recent');
}

export function workspaceDeployments(userId: string) {
  const limit = 3;
  const recent = latestForProject(limit);
  return db.select({
    projectId: projects.id, projectName: projects.name,
    id: recent.id, environment: recent.environment, status: recent.status, createdAt: recent.createdAt,
  }).from(projects).innerJoinLateral(recent, sql`true`).where(eq(projects.userId, userId))
    .orderBy(desc(recent.createdAt), desc(recent.id)).limit(limit);
}

export async function buildMessages(deploymentId: string) {
  const events = await db.select({ message: deploymentEvents.message }).from(deploymentEvents)
    .where(and(eq(deploymentEvents.deploymentId, deploymentId), eq(deploymentEvents.status, 'building')))
    .orderBy(deploymentEvents.sequence);
  return events.map(event => event.message).join('\n');
}

export async function getDeployment(userId: string, projectId: string, deploymentId: string) {
  const [deployment] = await db.select({
    ...summary, projectName: projects.name, repository: deployments.repository, root: deployments.root,
    framework: deployments.framework, installCommand: deployments.installCommand,
    buildCommand: deployments.buildCommand, outputDirectory: deployments.outputDirectory,
    buildStartedAt: buildJobs.buildStartedAt, buildFinishedAt: buildJobs.buildFinishedAt,
    previewHost: deployments.previewHost, finishedAt: deployments.finishedAt,
    promotedFromId: deployments.promotedFromId,
    previouslyLive: sql<boolean>`exists (select 1 from ${productionReleases} where ${productionReleases.deploymentId} = ${deployments.id})`,
    outputBytes: sql<number | null>`(${buildJobs.artifact}->>'size')::integer`,
    sourcePrepared: sql<boolean>`coalesce(${buildJobs.status} = 'prepared', false)`, failureReason: deployments.failureReason,
  }).from(deployments).innerJoin(projects, eq(projects.id, deployments.projectId))
    .leftJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
    .where(and(eq(projects.userId, userId), eq(projects.id, projectId), eq(deployments.id, deploymentId)));
  if (!deployment) return;
  const [buildLog, production] = await Promise.all([
    deployment.buildStartedAt ? buildMessages(deploymentId) : '',
    productionState({ id: projectId, name: deployment.projectName }),
  ]);
  const { previewHost, ...details } = deployment;
  return { ...details, production, buildLog, previewUrl: details.status === 'ready' && previewHost ? previewUrl(previewHost) : null };
}

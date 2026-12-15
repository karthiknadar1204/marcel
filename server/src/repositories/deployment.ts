import { buildSettings } from '../validators/build';
import type { HistoryQuery } from '../validators/project';
import { recordEvent } from './deployment-events';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { branchRoutes, buildJobs, deploymentEvents, deployments, productionReleases, projects, projectVariables } from '../models';

const summary = {
  id: deployments.id, status: deployments.status, environment: deployments.environment,
  branch: deployments.branch, commitSha: deployments.commitSha, commitMessage: deployments.commitMessage,
  createdAt: deployments.createdAt,
};

export async function enqueueBuild(tx: Transaction, input: typeof deployments.$inferInsert) {
  const [project] = await tx.select({ settings: projects.buildSettings, cacheId: projects.cacheId })
    .from(projects).where(eq(projects.id, input.projectId));
  const settings = input.buildSettings ?? { ...buildSettings.parse(project.settings ?? {}), cacheId: project.cacheId, restoreCache: true };
  const [deployment] = await tx.insert(deployments).values({
    ...input, buildSettings: settings, installCommand: settings.install ?? input.installCommand,
    buildCommand: settings.build ?? input.buildCommand, outputDirectory: settings.output ?? input.outputDirectory,
  }).returning(summary);
  await recordEvent(tx, { deploymentId: deployment.id, status: deployment.status });
  const variables = await tx.select({ key: projectVariables.key, encryptedValue: projectVariables.encryptedValue })
    .from(projectVariables).where(and(eq(projectVariables.projectId, input.projectId),
      inArray(projectVariables.target, ['both', deployment.environment]))).orderBy(projectVariables.target);
  await tx.insert(buildJobs).values({ deploymentId: deployment.id, variables });
  return deployment;
}

export async function findRequest(tx: Transaction, projectId: string, requestId: string) {
  const [existing] = await tx.select({ ...summary, rebuiltFromId: deployments.rebuiltFromId, promotedFromId: deployments.promotedFromId }).from(deployments)
    .where(and(eq(deployments.projectId, projectId), eq(deployments.requestId, requestId)));
  return existing;
}

export async function releaseTarget(tx: Transaction, projectId: string, deploymentId: string) {
  const [result] = await tx.select({ target: deployments, artifact: buildJobs.artifact })
    .from(deployments).leftJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
    .where(and(eq(deployments.projectId, projectId), eq(deployments.id, deploymentId)));
  return result;
}

type Filters = Pick<HistoryQuery, 'q' | 'environment' | 'status' | 'days'>;

export async function recentDeployments(projectId: string, limit: number, offset: number, filters: Filters) {
  const { q, environment, status, days } = filters;
  const rows = await db.select({
    ...summary, start: buildJobs.buildStartedAt, finish: buildJobs.buildFinishedAt,
  }).from(deployments).leftJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id)).where(and(
    eq(deployments.projectId, projectId),
    environment && eq(deployments.environment, environment),
    status && eq(deployments.status, status),
    days && sql`${deployments.createdAt} >= now() - ${Number(days)}::int * interval '1 day'`,
    q ? sql`strpos(lower(concat_ws(' ', ${deployments.branch}, ${deployments.commitSha}, ${deployments.commitMessage})), lower(${q})) > 0` : undefined,
  ))
    .orderBy(desc(deployments.createdAt), desc(deployments.id)).limit(limit).offset(offset);
  return rows.map(({ start, finish, ...row }) => start && finish
    ? { ...row, buildDurationMs: finish.getTime() - start.getTime() }
    : row);
}

export function latestForProject(limit: number) {
  return db.select({
    ...summary,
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

export async function buildMessages(deploymentId: string, tx?: Transaction) {
  const events = await (tx ?? db).select({ message: deploymentEvents.message }).from(deploymentEvents)
    .where(and(eq(deploymentEvents.deploymentId, deploymentId), eq(deploymentEvents.status, 'building')))
    .orderBy(deploymentEvents.sequence);
  return events.map(event => event.message).join('\n');
}

export async function findDeployment(userId: string, projectId: string, deploymentId: string) {
  const [deployment] = await db.select({
    ...summary, projectName: projects.name, repository: deployments.repository, root: deployments.root,
    trigger: deployments.trigger, buildSettings: deployments.buildSettings, branchHost: branchRoutes.host, pullRequest: branchRoutes.pullRequest,
    framework: deployments.framework, installCommand: deployments.installCommand,
    buildCommand: deployments.buildCommand, outputDirectory: deployments.outputDirectory,
    buildStartedAt: buildJobs.buildStartedAt, buildFinishedAt: buildJobs.buildFinishedAt,
    previewHost: deployments.previewHost, finishedAt: deployments.finishedAt,
    rebuiltFromId: deployments.rebuiltFromId, promotedFromId: deployments.promotedFromId,
    previouslyLive: sql<boolean>`exists (select 1 from ${productionReleases} where ${productionReleases.deploymentId} = ${deployments.id})`,
    outputBytes: sql<number | null>`(${buildJobs.artifact}->>'size')::integer`,
    sourcePrepared: sql<boolean>`coalesce(${buildJobs.status} = 'prepared', false)`, failureReason: deployments.failureReason,
  }).from(deployments).innerJoin(projects, eq(projects.id, deployments.projectId))
    .leftJoin(branchRoutes, and(eq(branchRoutes.projectId, projects.id), eq(branchRoutes.deploymentId, deployments.id)))
    .leftJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
    .where(and(eq(projects.userId, userId), eq(projects.id, projectId), eq(deployments.id, deploymentId)));
  return deployment;
}

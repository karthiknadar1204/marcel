import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { branchRoutes, deployments, projects } from '../models';
import { findRequest } from '../repositories/deployment';
import { findProject, lockProject } from '../repositories/project';
import { lockRoute, productionState } from '../repositories/production';
import { revision } from '../validators/source';
import { enqueueProjectBuild } from './deployment';
import { linkRequest, readRevision } from './cli-project';

export const cliBuild = z.strictObject({
  ...linkRequest.pick({ repository: true, root: true }).shape, revision,
  requestId: z.uuid(), environment: z.enum(['preview', 'production']), dryRun: z.boolean(),
});

type Build = z.infer<typeof cliBuild>;

async function matchingBuild(tx: Transaction, project: typeof projects.$inferSelect, input: Build, currentId: string | null) {
  const previous = await findRequest(tx, project.id, input.requestId);
  if (previous) {
    if (previous.promotedFromId || previous.rebuiltFromId || previous.environment !== input.environment ||
        previous.commitSha !== input.revision.sha || previous.branch !== input.revision.branch) {
      throw new ServiceError(409, 'Request ID already used for another deployment.');
    }
    return previous;
  }
  const [match] = await tx.select({ id: deployments.id, status: deployments.status })
    .from(deployments).where(and(
      eq(deployments.projectId, project.id), eq(deployments.commitSha, input.revision.sha),
      eq(deployments.branch, input.revision.branch), eq(deployments.environment, input.environment),
      eq(deployments.root, project.root), gte(deployments.createdAt, project.updatedAt),
      sql`${deployments.buildSettings}->>'cacheId' = ${project.cacheId}`,
      inArray(deployments.status, ['queued', 'preparing', 'building', 'publishing', 'ready']),
    )).orderBy(desc(deployments.createdAt)).limit(1);
  if (match?.status === 'ready' && input.environment === 'production' && currentId !== match.id) return;
  return match;
}

export async function deployRevision(userId: string, id: string, input: Build) {
  const project = await findProject(userId, id);
  if (!project) throw new ServiceError(404, 'Project not found.');
  if (project.repository.toLowerCase() !== input.repository.toLowerCase() || project.root !== input.root) {
    throw new ServiceError(409, 'Repository or root changed. Relink the project.');
  }
  const production = input.environment === 'production';
  if (production && !(await productionState(project)).autoAssign) {
    throw new ServiceError(409, 'Production is paused after a rollback. Resume it before deploying.');
  }
  const verified = await readRevision(userId, { repository: project.repository, root: project.root,
    githubAccountId: project.githubAccountId, revision: input.revision });
  if (project.repositoryId !== verified.repositoryId) throw new ServiceError(409, 'GitHub repository identity changed.');
  const { source } = verified;
  if (input.dryRun) return { dryRun: true as const, projectId: id, name: project.name, root: project.root,
    environment: input.environment, repository: project.repository, branch: source.branch, commitSha: source.sha,
    framework: source.framework, packageManager: source.packageManager };

  return db.transaction(async tx => {
    const locked = await lockProject(tx, userId, id);
    if (locked.updatedAt.getTime() !== project.updatedAt.getTime()) {
      throw new ServiceError(409, 'Project changed during inspection. Try again.');
    }
    const route = production ? await lockRoute(tx, locked) : null;
    if (route && !route.autoAssign) throw new ServiceError(409, 'Production is paused.');
    const match = await matchingBuild(tx, locked, input, route?.currentId ?? null);
    if (match) return { dryRun: false as const, id: match.id, status: match.status, created: false };
    const build = await enqueueProjectBuild(tx, {
      ...locked, source, githubInstallationId: verified.manualInstallationId, manualInstallationId: null,
    }, input);
    if (locked.githubInstallationId && production === (source.branch === locked.branch)) {
      await tx.insert(branchRoutes).values({ projectId: id, branch: source.branch, deploymentId: build.id })
        .onConflictDoUpdate({ target: [branchRoutes.projectId, branchRoutes.branch], set: { deploymentId: build.id } });
    }
    return { dryRun: false as const, id: build.id, status: build.status, created: true };
  });
}

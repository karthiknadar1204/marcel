import { db, type Transaction } from '../config/db';
import { eq } from 'drizzle-orm';
import { productionRoutes } from '../models';
import { ServiceError } from '../errors/service-error';
import { enqueueBuild, findRequest, releaseTarget } from '../repositories/deployment';
import { lockRoute, previouslyLive, scheduleProduction, switchProduction } from '../repositories/production';
import { lockProject } from '../repositories/project';
import type { ReleaseRequest } from '../validators/deployment';

function conflict(message: string): never {
  throw new ServiceError(409, message);
}

async function checkedTarget(tx: Transaction, projectId: string, currentId: string | null, input: Exclude<ReleaseRequest, { action: 'resume' }>) {
  const result = await releaseTarget(tx, projectId, input.deploymentId);
  if (!result) throw new ServiceError(404, 'Deployment not found.');
  const { target } = result;
  if (target.status !== 'ready' || !target.previewHost || !result.artifact) conflict('Choose a ready deployment.');
  if (target.id === currentId) conflict('This deployment is already live.');
  if (input.action === 'rollback' && (target.environment !== 'production' || !await previouslyLive(tx, projectId, target.id))) {
    conflict('Choose a deployment that previously served production.');
  }
  return target;
}

export function planRelease(userId: string, projectId: string, input: ReleaseRequest) {
  return db.transaction(async tx => {
    const project = await lockProject(tx, userId, projectId);
    const [route] = await tx.select().from(productionRoutes).where(eq(productionRoutes.projectId, projectId));
    if (input.revision !== (route?.revision ?? 0)) conflict('Production changed. Refresh to review the latest release.');
    if (input.action === 'resume') {
      if (route?.autoAssign !== false || !route.currentId) conflict('Automatic assignment is already enabled.');
      return { id: route.currentId, rebuild: false, name: project.name };
    }
    const target = await checkedTarget(tx, projectId, route?.currentId ?? null, input);
    return { id: target.id, rebuild: target.environment === 'preview', commitSha: target.commitSha, name: project.name };
  });
}

export function changeRelease(userId: string, projectId: string, input: ReleaseRequest) {
  return db.transaction(async tx => {
    const project = await lockProject(tx, userId, projectId);
    if (input.action === 'promote') {
      const existing = await findRequest(tx, projectId, input.requestId);
      if (existing) {
        if (existing.promotedFromId !== input.deploymentId) conflict('That request was used for another deployment.');
        return { id: existing.id, queued: true };
      }
    }
    const route = await lockRoute(tx, project);
    if (input.revision !== route.revision) conflict('Production changed. Refresh to review the latest release.');
    if (input.action === 'resume') {
      if (route.autoAssign || !route.currentId) conflict('Automatic assignment is already enabled.');
      await switchProduction(tx, route, 'resume', route.currentId, userId);
      return { id: route.currentId, queued: false };
    }

    const target = await checkedTarget(tx, projectId, route.currentId, input);
    if (input.action === 'promote' && target.environment === 'preview') {
      const build = await enqueueBuild(tx, {
        projectId, requestId: input.requestId, environment: 'production', trigger: 'redeploy', promotedFromId: target.id,
        repositoryId: target.repositoryId, repository: target.repository, githubInstallationId: target.githubInstallationId,
        branch: target.branch, root: target.root, commitSha: target.commitSha, commitMessage: target.commitMessage,
        commitAuthor: target.commitAuthor, commitDate: target.commitDate, framework: target.framework,
        packageManager: target.packageManager, installCommand: target.installCommand, buildCommand: target.buildCommand,
        outputDirectory: target.outputDirectory,
      });
      await scheduleProduction(tx, route, build.id);
      return { id: build.id, queued: true };
    }

    await switchProduction(tx, route, input.action, target.id, userId);
    return { id: target.id, queued: false };
  });
}

import { db, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { enqueueBuild, findRequest, releaseTarget } from '../repositories/deployment';
import { lockRoute, scheduleProduction } from '../repositories/production';
import { lockProject } from '../repositories/project';
import { buildSettings, type RedeployRequest } from '../validators/build';

async function source(tx: Transaction, userId: string, projectId: string, input: RedeployRequest) {
  const project = await lockProject(tx, userId, projectId);
  const existing = await findRequest(tx, projectId, input.requestId);
  if (existing) {
    if (existing.rebuiltFromId !== input.deploymentId || existing.environment !== input.environment) {
      throw new ServiceError(409, 'That request was used for a different deployment.');
    }
    return { existing, target: existing };
  }
  const result = await releaseTarget(tx, projectId, input.deploymentId);
  if (!result) throw new ServiceError(404, 'Deployment not found.');
  const { target } = result;
  if (!['ready', 'failed', 'canceled'].includes(target.status) || target.repositoryId !== project.repositoryId) {
    throw new ServiceError(409, 'Select a finished deployment from the linked repository.');
  }
  return { project, target, existing: undefined };
}

export function planRedeploy(userId: string, projectId: string, input: RedeployRequest) {
  return db.transaction(async tx => {
    const { target, existing } = await source(tx, userId, projectId, input);
    return {
      dryRun: true, projectId, deploymentId: input.deploymentId, commitSha: target.commitSha, branch: target.branch,
      environment: input.environment, restoreCache: input.restoreCache, existingId: existing?.id ?? null,
    };
  });
}

export function redeploy(userId: string, projectId: string, input: RedeployRequest) {
  return db.transaction(async tx => {
    const { project, target, existing } = await source(tx, userId, projectId, input);
    if (existing) return existing.id;
    const { repositoryId, repository, root, branch, commitSha, commitMessage, commitAuthor, commitDate,
      framework, packageManager, installCommand, buildCommand, outputDirectory } = target;
    const settings = target.buildSettings ?? buildSettings.parse({});
    const build = await enqueueBuild(tx, {
      repositoryId, repository, root, branch, commitSha, commitMessage, commitAuthor, commitDate,
      framework, packageManager, installCommand, buildCommand, outputDirectory,
      projectId, requestId: input.requestId, environment: input.environment, trigger: 'redeploy',
      rebuiltFromId: target.id, githubInstallationId: project.githubInstallationId ?? project.manualInstallationId,
      buildSettings: { ...settings, checks: project.buildSettings?.checks ?? settings.checks,
        cacheId: project.cacheId, restoreCache: input.restoreCache },
    });
    if (input.environment === 'production' && !input.stageOnly) {
      const route = await lockRoute(tx, project);
      if (route.autoAssign) await scheduleProduction(tx, route, build.id);
    }
    return build.id;
  });
}

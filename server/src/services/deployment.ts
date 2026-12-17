import { db, type Transaction } from '../config/db';
import { previewUrl } from '../config/preview';
import { ServiceError } from '../errors/service-error';
import { buildMessages, enqueueBuild, findDeployment, findRequest } from '../repositories/deployment';
import { lockRoute, productionState, scheduleProduction } from '../repositories/production';
import { lockProject } from '../repositories/project';
import type { projects } from '../models';
import type { DeploymentRequest } from '../validators/deployment';

export async function enqueueProjectBuild(
  tx: Transaction, project: typeof projects.$inferSelect,
  { requestId, environment, stageOnly }: Pick<DeploymentRequest, 'requestId' | 'environment' | 'stageOnly'>,
) {
  const { source, repository, repositoryId, root } = project;
  const githubInstallationId = project.githubInstallationId ?? project.manualInstallationId;
  if (!source) throw new ServiceError(409, 'Select a commit in Edit setup before deploying.');
  const deployment = await enqueueBuild(tx, {
    projectId: project.id, requestId, environment, trigger: 'manual', repository, repositoryId, githubInstallationId, root,
    branch: source.branch, commitSha: source.sha, commitMessage: source.message,
    commitAuthor: source.author, commitDate: source.date ? new Date(source.date) : null,
    framework: source.framework, packageManager: source.packageManager, installCommand: source.installCommand,
    buildCommand: source.buildCommand, outputDirectory: source.outputDirectory,
  });
  if (environment === 'production') {
    const route = await lockRoute(tx, project);
    if (route.autoAssign && !stageOnly) await scheduleProduction(tx, route, deployment.id);
  }
  return deployment;
}

export function queueDeployment(userId: string, projectId: string, input: DeploymentRequest) {
  return db.transaction(async tx => {
    const project = await lockProject(tx, userId, projectId);

    const { requestId, environment } = input;
    const existing = await findRequest(tx, projectId, requestId);
    if (existing) {
      const { promotedFromId, rebuiltFromId, ...deployment } = existing;
      if (promotedFromId || rebuiltFromId || deployment.commitSha !== input.commitSha || deployment.environment !== environment) {
        throw new ServiceError(409, 'That request was used for a different deployment.');
      }
      return { deployment, created: false };
    }

    if (project.source?.sha !== input.commitSha || project.updatedAt.toISOString() !== input.projectUpdatedAt) {
      throw new ServiceError(409, 'Project settings changed. Reload and review them before deploying.');
    }
    const deployment = await enqueueProjectBuild(tx, project, input);
    return { deployment, created: true };
  });
}

export async function getDeployment(userId: string, projectId: string, deploymentId: string, includeLogs: boolean) {
  const deployment = await findDeployment(userId, projectId, deploymentId);
  if (!deployment) return;
  const [buildLog, production] = await Promise.all([
    includeLogs && deployment.buildStartedAt ? buildMessages(deploymentId) : '',
    productionState({ id: projectId, name: deployment.projectName }),
  ]);
  const { previewHost, branchHost, ...details } = deployment;
  return { ...details, production, buildLog, branchUrl: details.status === 'ready' && branchHost ? previewUrl(branchHost) : null,
    previewUrl: details.status === 'ready' && previewHost ? previewUrl(previewHost) : null };
}

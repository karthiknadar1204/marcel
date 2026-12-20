import { dispatchBuild } from '../integrations/aws/deployment-queue';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../config/db';
import { GitHubError } from '../integrations/github/client';
import { branchAlias, retireAlias } from '../integrations/aws/runtime';
import { branchRoutes, deployments, projects } from '../models';
import { enqueueBuild, findRequest } from '../repositories/deployment';
import { lockRoute, scheduleProduction } from '../repositories/production';
import { lockProject } from '../repositories/project';
import { branchName, sha } from '../validators/source';
import { unchanged } from './changed-paths';
import { inspectSource } from './framework';
import { installationSource } from './github-source';

const delivery = z.object({
  id: z.guid(), repositoryId: z.int().positive(), installationId: z.int().positive(),
  repository: z.string().regex(/^[\w.-]+\/[\w.-]+$/), branch: branchName, sha,
  action: z.enum(['push', 'pull_request', 'close', 'delete']), pullRequest: z.int().positive().optional(),
});

type Delivery = z.infer<typeof delivery>;
type Project = typeof projects.$inferSelect;

async function applyDelivery(event: Delivery, project: Project) {
  const { id: projectId, root, userId } = project;
  const { id: requestId, repositoryId, repository, installationId: githubInstallationId, branch, pullRequest, action } = event;
  const source = await installationSource(repository, repositoryId, githubInstallationId);
  const production = branch === project.branch;
  const where = and(eq(branchRoutes.projectId, projectId), eq(branchRoutes.branch, branch));
  if (production && action !== 'push') return;
  if (action === 'close' || action === 'delete') {
    if (action === 'delete') {
      try {
        await source.head(branch);
        return;
      } catch (error) {
        if (!(error instanceof GitHubError && error.status === 404)) throw error;
      }
    }
    return db.transaction(async tx => {
      const [removed] = await tx.delete(branchRoutes).where(and(where, pullRequest ? eq(branchRoutes.pullRequest, pullRequest) : undefined))
        .returning({ host: branchRoutes.host });
      if (removed?.host) await retireAlias(projectId, branchAlias(branch));
    });
  }

  if (await source.head(branch) !== event.sha) return;
  const revision = await inspectSource(source, root, { branch, sha: event.sha });
  return db.transaction(async tx => {
    const current = await lockProject(tx, userId, projectId);
    if (current.githubInstallationId !== githubInstallationId || current.repositoryId !== repositoryId ||
        current.root !== root || current.branch !== project.branch || await findRequest(tx, projectId, requestId)) return;
    if (await source.head(branch) !== event.sha) return;
    const [last] = await tx.select({ sha: deployments.commitSha, status: deployments.status, pr: branchRoutes.pullRequest })
      .from(branchRoutes).innerJoin(deployments, eq(deployments.id, branchRoutes.deploymentId)).where(where);
    if (last?.sha === event.sha) {
      if (pullRequest) await tx.update(branchRoutes).set({ pullRequest }).where(where);
      return;
    }
    if (current.buildSettings?.skipUnchanged && last?.status === 'ready' && !pullRequest &&
        await unchanged(source, root, last.sha, event.sha)) return;
    const deployment = await enqueueBuild(tx, {
      projectId, repositoryId, repository, githubInstallationId, requestId, root, branch,
      environment: production ? 'production' : 'preview', trigger: action,
      commitSha: revision.sha, commitMessage: revision.message, commitAuthor: revision.author,
      commitDate: revision.date ? new Date(revision.date) : null, framework: revision.framework,
      packageManager: revision.packageManager, installCommand: revision.installCommand,
      buildCommand: revision.buildCommand, outputDirectory: revision.outputDirectory,
    });
    const next = { pullRequest: pullRequest ?? last?.pr ?? null, deploymentId: deployment.id };
    await tx.insert(branchRoutes).values({ projectId, branch, ...next })
      .onConflictDoUpdate({ target: [branchRoutes.projectId, branchRoutes.branch], set: next });
    if (production) {
      const route = await lockRoute(tx, current);
      if (route.autoAssign) await scheduleProduction(tx, route, deployment.id);
    }
    console.info('GitHub deployment', deployment.id, deployment.environment, event.sha);
    return deployment.id;
  });
}

export async function handleDelivery(message: unknown) {
  const event = delivery.parse(message);
  const matches = await db.select().from(projects).where(and(
    isNull(projects.deletionRequestedAt), eq(projects.githubInstallationId, event.installationId), eq(projects.repositoryId, event.repositoryId),
  ));
  for (const project of matches) {
    const id = await applyDelivery(event, project);
    if (id) await dispatchBuild(id);
  }
}

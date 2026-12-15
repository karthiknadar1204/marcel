import { and, eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { db } from './config/db';
import { buildJobs, deployments, productionReleases, projects } from './config/schema';
import { enqueueBuild } from './deployments';
import { lockRoute, scheduleProduction, switchProduction } from './production';

const revision = z.int().nonnegative();
export const releaseRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('promote'), deploymentId: z.uuid(), revision, requestId: z.uuid() }),
  z.strictObject({ action: z.literal('rollback'), deploymentId: z.uuid(), revision }),
  z.strictObject({ action: z.literal('resume'), revision }),
]);

function conflict(message: string): never {
  throw new HTTPException(409, { message });
}

export function changeRelease(userId: string, projectId: string, input: z.infer<typeof releaseRequest>) {
  return db.transaction(async tx => {
    const [project] = await tx.select({ id: projects.id, name: projects.name }).from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId))).for('update');
    if (!project) throw new HTTPException(404, { message: 'Project not found.' });
    if (input.action === 'promote') {
      const [existing] = await tx.select({ id: deployments.id, promotedFromId: deployments.promotedFromId })
        .from(deployments).where(and(eq(deployments.projectId, projectId), eq(deployments.requestId, input.requestId)));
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

    const [result] = await tx.select({ target: deployments, artifact: buildJobs.artifact })
      .from(deployments).leftJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
      .where(and(eq(deployments.projectId, projectId), eq(deployments.id, input.deploymentId)));
    if (!result) throw new HTTPException(404, { message: 'Deployment not found.' });
    const { target } = result;
    if (target.status !== 'ready' || !target.previewHost || !result.artifact) conflict('Choose a ready deployment.');
    if (target.id === route.currentId) conflict('This deployment is already live.');

    if (input.action === 'rollback') {
      const [prior] = await tx.select({ id: productionReleases.deploymentId }).from(productionReleases)
        .where(and(eq(productionReleases.projectId, projectId), eq(productionReleases.deploymentId, target.id))).limit(1);
      if (!prior || target.environment !== 'production') conflict('Choose a deployment that previously served production.');
    } else if (target.environment === 'preview') {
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

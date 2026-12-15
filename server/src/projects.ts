import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { rm } from 'node:fs/promises';
import { z } from 'zod';
import { auth } from './config/auth';
import { db } from './config/db';
import { deployments, projects, projectVariables } from './models';
import { removeRelease } from './integrations/aws/storage';
import {
  deploymentRequest, getDeployment, latestForProject, queueDeployment, recentDeployments, workspaceDeployments,
} from './services/deployment';
import { inspectSource } from './services/framework';
import { GitHubSource, installationSource, sourceError, type Revision } from './services/github-source';
import { resolveRepository } from './github';
import { encryptVariables, projectImport, projectSettings } from './validators/project';
import { projectSourceDirectory } from './services/source-files';
import { productionState, releaseHistory } from './services/production';
import { changeRelease, releaseRequest } from './services/release';

export const projectRoutes = new Hono<{ Variables: { userId: string } }>();

const owned = (userId: string, id: string) => and(eq(projects.userId, userId), eq(projects.id, id));
const variableFields = { key: projectVariables.key, target: projectVariables.target };
const missing = { error: 'Project not found.' };

projectRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'Sign in required.' }, 401);
  if (c.req.method !== 'GET') {
    const origin = c.req.header('Origin');
    if (origin && origin !== new URL(process.env.BETTER_AUTH_URL!).origin) return c.json({ error: 'Invalid origin.' }, 403);
    if (c.req.header('Content-Type')?.split(';')[0] !== 'application/json') return c.json({ error: 'Expected JSON.' }, 415);
  }
  c.set('userId', session.user.id);
  await next();
});

projectRoutes.use('/:id/*', async (c, next) => {
  if (!z.uuid().safeParse(c.req.param('id')).success) return c.json(missing, 404);
  await next();
});

projectRoutes.use('*', bodyLimit({
  maxSize: 512 * 1024,
  onError: c => c.json({ error: 'Project settings exceed 512 KB.' }, 413),
}));

projectRoutes.onError((error, c) => {
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  const cause = error.cause;
  if (cause instanceof Error && 'code' in cause && cause.code === '23505') {
    return c.json({ error: 'This workspace already uses that project name or repository directory.' }, 409);
  }
  console.error('Project request failed', c.req.method, error.name, cause?.constructor?.name,
    cause && typeof cause === 'object' && 'code' in cause ? cause.code : 'unknown');
  return c.json({ error: 'Unable to access project data. Try again.' }, 500);
});

projectRoutes.get('/', async c => {
  const page = z.coerce.number().int().min(1).max(100000).safeParse(c.req.query('page') ?? 1);
  if (!page.success) return c.json({ error: 'Invalid page.' }, 400);
  const size = 25;
  const userId = c.get('userId');
  const latest = latestForProject(1);
  const [items, deployments] = await Promise.all([
    db.select({
      id: projects.id, name: projects.name, repository: projects.repository, root: projects.root,
      latestStatus: latest.status,
    }).from(projects).leftJoinLateral(latest, sql`true`).where(eq(projects.userId, userId))
      .orderBy(desc(projects.updatedAt), projects.id).limit(size + 1).offset((page.data - 1) * size),
    workspaceDeployments(userId),
  ]);
  return c.json({ projects: items.slice(0, size), hasMore: items.length > size, deployments });
});

projectRoutes.get('/:id', async c => {
  const [project] = await db.select({
    id: projects.id, name: projects.name, root: projects.root, githubAccountId: projects.githubAccountId,
    repositoryId: projects.repositoryId, repository: projects.repository, branch: projects.branch, private: projects.private,
    source: projects.source, updatedAt: projects.updatedAt,
  }).from(projects).where(owned(c.get('userId'), c.req.param('id')));
  if (!project) return c.json(missing, 404);
  const [variables, deployments, production] = await Promise.all([
    db.select(variableFields).from(projectVariables)
      .where(eq(projectVariables.projectId, project.id)).orderBy(projectVariables.key, projectVariables.target),
    recentDeployments(project.id, 5, 0),
    productionState(project),
  ]);
  return c.json({ ...project, variables, deployments, production });
});

projectRoutes.get('/:id/history', async c => {
  const query = z.object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    view: z.enum(['deployments', 'releases']).default('deployments'),
  }).safeParse(c.req.query());
  if (!query.success) return c.json({ error: 'Invalid history page.' }, 400);
  const [project] = await db.select({ id: projects.id, name: projects.name }).from(projects)
    .where(owned(c.get('userId'), c.req.param('id')));
  if (!project) return c.json(missing, 404);
  const { page, view } = query.data;
  const limit = 20;
  const offset = (page - 1) * limit;
  const [production, rows] = await Promise.all([
    productionState(project),
    view === 'releases' ? releaseHistory(project.id, offset, limit + 1) : recentDeployments(project.id, limit + 1, offset),
  ]);
  return c.json({ project, production, view, items: rows.slice(0, limit), hasMore: rows.length > limit });
});

projectRoutes.post('/:id/production', async c => {
  const input = releaseRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Invalid production action.' }, 400);
  const result = await changeRelease(c.get('userId'), c.req.param('id'), input.data);
  return c.json(result, result.queued ? 202 : 200);
});

projectRoutes.post('/:id/deployments', async c => {
  const input = deploymentRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Invalid deployment request.' }, 400);
  const result = await queueDeployment(c.get('userId'), c.req.param('id'), input.data);
  return c.json(result.deployment, result.created ? 201 : 200);
});

projectRoutes.get('/:id/deployments/:deploymentId', async c => {
  const { id, deploymentId } = c.req.param();
  if (!z.uuid().safeParse(deploymentId).success) return c.json({ error: 'Deployment not found.' }, 404);
  const deployment = await getDeployment(c.get('userId'), id, deploymentId);
  return deployment ? c.json(deployment) : c.json({ error: 'Deployment not found.' }, 404);
});

async function projectSource(headers: Headers, accountId: string, repoId: number, root: string, revision: Revision) {
  const access = await resolveRepository(headers, accountId, repoId);
  if ('error' in access) throw new HTTPException(access.status, { message: access.error });
  const { repo, githubInstallationId, token } = access;
  const source = await inspectSource(new GitHubSource(repo.fullName, token), root, revision).catch(error => {
    throw sourceError(error);
  });
  return { source, githubInstallationId, repository: repo.fullName, branch: repo.defaultBranch, private: repo.private };
}

projectRoutes.get('/:id/archive', async c => {
  const id = c.req.param('id');
  const [project] = await db.select({
    githubAccountId: projects.githubAccountId, repositoryId: projects.repositoryId, source: projects.source,
  }).from(projects).where(owned(c.get('userId'), id));
  if (!project) return c.json(missing, 404);
  if (!project.source) return c.json({ error: 'Select a commit from Edit setup first.' }, 409);
  const access = await resolveRepository(c.req.raw.headers, project.githubAccountId, project.repositoryId);
  if ('error' in access) return c.json({ error: access.error }, access.status);
  try {
    const { repo, githubInstallationId, token } = access;
    const source = githubInstallationId && process.env.GITHUB_APP_PRIVATE_KEY_PATH
      ? await installationSource(repo.fullName, repo.id, githubInstallationId)
      : new GitHubSource(repo.fullName, token);
    const archive = await source.archive(project.source.sha);
    c.header('Content-Type', 'application/gzip');
    c.header('Content-Disposition', `attachment; filename="source-${project.source.sha}.tar.gz"`);
    c.header('X-Content-Type-Options', 'nosniff');
    return c.body(archive);
  } catch (error) {
    throw sourceError(error);
  }
});

projectRoutes.post('/', async c => {
  const input = projectImport.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Check the project name, directory and environment variables.' }, 400);
  const { name, root, githubAccountId, repositoryId, variables } = input.data;
  const userId = c.get('userId');
  const source = await projectSource(c.req.raw.headers, githubAccountId, repositoryId, root, input.data.revision);
  const values = await encryptVariables(variables);
  const result = await db.transaction(async tx => {
    const [created] = await tx.insert(projects).values({
      userId, name, root, githubAccountId, repositoryId, ...source,
    }).onConflictDoNothing().returning({ id: projects.id });
    if (!created) {
      const [existing] = await tx.select({ id: projects.id }).from(projects).where(and(
        eq(projects.userId, userId), eq(projects.repositoryId, repositoryId), eq(projects.root, root),
      ));
      return existing ? { id: existing.id, created: false } : null;
    }
    if (values.length) await tx.insert(projectVariables).values(values.map(row => ({
      ...row, projectId: created.id, encryptedValue: row.encryptedValue!,
    })));
    return { id: created.id, created: true };
  });
  if (!result) return c.json({ error: 'This workspace already has a project with that name.' }, 409);
  return c.json(result, result.created ? 201 : 200);
});

projectRoutes.put('/:id', async c => {
  const input = projectSettings.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Check the project name, directory and environment variables.' }, 400);
  const { name, root, variables } = input.data;
  const id = c.req.param('id');
  const [current] = await db.select({
    githubAccountId: projects.githubAccountId, repositoryId: projects.repositoryId,
  }).from(projects).where(owned(c.get('userId'), id));
  if (!current) return c.json(missing, 404);
  const source = await projectSource(c.req.raw.headers, current.githubAccountId, current.repositoryId, root, input.data.revision);
  const values = await encryptVariables(variables);
  const updated = await db.transaction(async tx => {
    const [project] = await tx.update(projects).set({ name, root, ...source, updatedAt: new Date() })
      .where(owned(c.get('userId'), id)).returning({ id: projects.id });
    if (!project) return null;
    const previous = await tx.delete(projectVariables).where(eq(projectVariables.projectId, id))
      .returning({ ...variableFields, encryptedValue: projectVariables.encryptedValue });
    const saved = new Map(previous.map(row => [`${row.key}:${row.target}`, row.encryptedValue]));
    const next = values.map(row => {
      const encryptedValue = row.encryptedValue ?? saved.get(`${row.key}:${row.target}`);
      if (!encryptedValue) throw new HTTPException(409, { message: 'A saved variable has changed. Reload the project and try again.' });
      return { ...row, projectId: id, encryptedValue };
    });
    if (next.length) await tx.insert(projectVariables).values(next);
    return project;
  });
  return updated ? c.json(updated) : c.json(missing, 404);
});

projectRoutes.delete('/:id', async c => {
  const id = c.req.param('id');
  const releases = await db.transaction(async tx => {
    const [project] = await tx.select({ id: projects.id }).from(projects)
      .where(owned(c.get('userId'), id)).for('update');
    if (!project) return null;
    const published = await tx.select({ id: deployments.id }).from(deployments)
      .where(and(eq(deployments.projectId, id), isNotNull(deployments.previewHost)));
    await tx.delete(projects).where(eq(projects.id, id));
    return published;
  });
  if (!releases) return c.json(missing, 404);
  for (const release of releases) {
    await removeRelease(release.id).catch(() => console.error('Release cleanup failed', release.id));
  }
  await rm(projectSourceDirectory(id), { recursive: true, force: true }).catch(() => {
    console.error('Could not remove project source files', id);
  });
  return c.body(null, 204);
});

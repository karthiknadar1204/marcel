import type { Handler } from 'hono';
import type { SessionEnv } from '../middleware/session';
import { notifyBuild } from '../integrations/aws/deployment-queue';
import * as projects from '../services/project';
import { deleteProject as requestDeletion } from '../services/project-deletion';
import { scheduleProjectDeletion } from '../workers/project-deletions';
import { historyQuery, projectImport, projectQuery, projectSettings } from '../validators/project';

type ProjectHandler = Handler<SessionEnv, '/:id'>;
const invalidSettings = { error: 'Check the project name, directory and environment variables.' };

export const listProjects: Handler<SessionEnv> = async c => {
  const input = projectQuery.safeParse(c.req.query());
  if (!input.success) return c.json({ error: 'Invalid project filters.' }, 400);
  return c.json(await projects.listProjects(c.get('userId'), input.data));
};

export const projectDetails: ProjectHandler = async c => {
  return c.json(await projects.getProject(c.get('userId'), c.req.param('id')));
};

export const projectDomains: ProjectHandler = async c => {
  return c.json(await projects.getDomains(c.get('userId'), c.req.param('id')));
};

export const history: ProjectHandler = async c => {
  const query = historyQuery.safeParse(c.req.query());
  if (!query.success) return c.json({ error: 'Invalid history page.' }, 400);
  return c.json(await projects.getHistory(c.get('userId'), c.req.param('id'), query.data, 20));
};

export const archive: ProjectHandler = async c => {
  const { archive, sha } = await projects.projectArchive(c.get('userId'), c.req.param('id'), c.req.raw.headers);
  c.header('Content-Type', 'application/gzip');
  c.header('Content-Disposition', `attachment; filename="source-${sha}.tar.gz"`);
  c.header('X-Content-Type-Options', 'nosniff');
  return c.body(archive);
};

export const createProject: Handler<SessionEnv> = async c => {
  const input = projectImport.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json(invalidSettings, 400);
  const result = await projects.importProject(c.get('userId'), c.req.raw.headers, input.data);
  if (!result) return c.json({ error: 'This workspace already has a project with that name.' }, 409);
  if (result.created) await notifyBuild(result.deploymentId);
  return c.json(result, result.created ? 201 : 200);
};

export const updateProject: ProjectHandler = async c => {
  const input = projectSettings.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json(invalidSettings, 400);
  const updated = await projects.editProject(c.get('userId'), c.req.param('id'), c.req.raw.headers, input.data);
  return updated ? c.json(updated) : c.json({ error: 'Project not found.' }, 404);
};

export const deleteProject: ProjectHandler = async c => {
  const result = await requestDeletion(c.get('userId'), c.req.param('id'));
  if (result === 'pending') {
    scheduleProjectDeletion(c.req.param('id'));
    return c.json({ status: 'disconnecting' }, 202);
  }
  return c.body(null, 204);
};

import { cancel, inspect, list, rebuild, submit } from '../controllers/cli-deployment.controller';
import { deploymentStream } from '../controllers/deployment-stream.controller';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../config/db';
import { body, requireScope, type CliEnv } from '../middleware/cli';
import { validateProjectId } from '../middleware/project';
import { projects } from '../models';
import { cliProject, cliProjectFields, linkProject, linkRequest } from '../services/cli-project';

export const cliProjects = new Hono<CliEnv>();
cliProjects.use('/:id/*', validateProjectId);
cliProjects.get('/', requireScope('projects:read'), async c => {
  const params = z.object({ page: z.coerce.number().int().positive().max(10000).default(1),
    repository: z.string().max(200).optional(), root: z.string().max(1024).optional() }).safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid project filters.' }, 400);
  const { page, repository, root } = params.data;
  const rows = await db.select(cliProjectFields).from(projects).where(and(eq(projects.userId, c.get('userId')),
    repository ? sql`lower(${projects.repository}) = lower(${repository})` : undefined,
    root ? eq(projects.root, root) : undefined,
  )).orderBy(asc(projects.name), projects.id).limit(51).offset((page - 1) * 50);
  return c.json({ projects: rows.slice(0, 50), hasMore: rows.length > 50 });
});
cliProjects.get('/:id', requireScope('projects:read'), async c => c.json(await cliProject(c.get('userId'), c.req.param('id'))));
cliProjects.post('/', requireScope('projects:create'), async c => {
  const result = await linkProject(c.get('userId'), await body(c, linkRequest));
  return c.json(result, result.created ? 201 : 200);
});

cliProjects.use('/:id/deployments/*', requireScope('deployments:read'));
cliProjects.use('/:id/deployments/:deploymentId/*', async (c, next) => {
  if (!z.uuid().safeParse(c.req.param('deploymentId')).success) return c.json({ error: 'Invalid deployment ID.' }, 400);
  await next();
});
cliProjects.get('/:id/deployments', list);
cliProjects.post('/:id/deployments', submit);
cliProjects.get('/:id/deployments/:deploymentId', inspect);
cliProjects.get('/:id/deployments/:deploymentId/events', deploymentStream);
cliProjects.post('/:id/deployments/:deploymentId/redeploy', rebuild);
cliProjects.post('/:id/deployments/:deploymentId/cancel', cancel);

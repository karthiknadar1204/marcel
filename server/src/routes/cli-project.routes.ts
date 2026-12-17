import { cliAnalytics } from './cli-analytics.routes';
import { cancel, inspect, list, rebuild, submit } from '../controllers/cli-deployment.controller';
import { cdnMetrics, runtimeDetails, runtimeEvents } from '../controllers/runtime.controller';
import { records, metrics } from '../controllers/cli-runtime.controller';
import { environmentChange, readEnvironment, updateEnvironment } from '../services/cli-environment';
import { changeDomain } from '../controllers/domain.controller';
import { projectDomains } from '../controllers/project.controller';
import { updateProduction } from '../controllers/deployment.controller';
import { rollbackTarget } from '../repositories/production';
import { getHistory } from '../services/project';
import { planRelease } from '../services/release';
import { releaseRequest } from '../validators/deployment';
import { deploymentStream } from '../controllers/deployment-stream.controller';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../config/db';
import { body, requireScope, type CliEnv } from '../middleware/cli';
import { validateProjectId } from '../middleware/project';
import { projects } from '../models';
import { cliProject, cliProjectFields, linkProject, linkRequest, readRevision } from '../services/cli-project';

export const cliProjects = new Hono<CliEnv>();
cliProjects.use('/:id/*', validateProjectId);
cliProjects.get('/', requireScope('projects:read'), async c => {
  const params = z.object({ page: z.coerce.number().int().positive().max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    repository: z.string().max(200).optional(), root: z.string().max(1024).optional() }).safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid project filters.' }, 400);
  const { page, limit, repository, root } = params.data;
  const rows = await db.select(cliProjectFields).from(projects).where(and(eq(projects.userId, c.get('userId')),
    repository ? sql`lower(${projects.repository}) = lower(${repository})` : undefined,
    root ? eq(projects.root, root) : undefined,
  )).orderBy(asc(projects.name), projects.id).limit(limit + 1).offset((page - 1) * limit);
  return c.json({ projects: rows.slice(0, limit), hasMore: rows.length > limit });
});
cliProjects.get('/:id', requireScope('projects:read'), async c => c.json(await cliProject(c.get('userId'), c.req.param('id'))));
cliProjects.post('/', requireScope('projects:create'), async c => {
  const input = await body(c, linkRequest.extend({ dryRun: z.boolean().optional() }));
  if (input.dryRun) {
    const { source } = await readRevision(c.get('userId'), input);
    return c.json({ dryRun: true, repository: input.repository, name: input.name, root: input.root,
      commitSha: source.sha, framework: source.framework });
  }
  const result = await linkProject(c.get('userId'), input);
  return c.json(result, result.created ? 201 : 200);
});

cliProjects.route('/:id/analytics', cliAnalytics);

cliProjects.get('/:id/runtime/logs', requireScope('logs:read'), records(false));
cliProjects.get('/:id/runtime/traces', requireScope('logs:read'), records(true));
cliProjects.get('/:id/runtime/metrics', requireScope('observability:read'), metrics);
cliProjects.get('/:id/runtime/cdn', requireScope('observability:read'), cdnMetrics);
cliProjects.get('/:id/runtime/events', requireScope('logs:read'), runtimeEvents);
cliProjects.get('/:id/runtime/:request', requireScope('logs:read'), runtimeDetails);

cliProjects.get('/:id/domains', requireScope('domains:read'), projectDomains);
cliProjects.post('/:id/domains', requireScope('domains:read'), requireScope('domains:write'), changeDomain);

cliProjects.use('/:id/environment', requireScope('environment:read'));
cliProjects.get('/:id/environment', async c => c.json(await readEnvironment(c.get('userId'), c.req.param('id'))));
cliProjects.post('/:id/environment', requireScope('environment:write'), async c => {
  const input = await body(c, environmentChange);
  if (input.target !== 'preview' && !c.get('credential').scopes.includes('deployments:production')) {
    return c.json({ error: 'Production variables require deployments:production.' }, 403);
  }
  return c.json(await updateEnvironment(c.get('userId'), c.req.param('id'), input));
});

cliProjects.use('/:id/production/*', requireScope('deployments:read'));
cliProjects.get('/:id/production', async c => {
  const params = z.object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }).safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid release page or limit.' }, 400);
  const id = c.req.param('id');
  const { project, production, items, hasMore } = await getHistory(c.get('userId'), id, { view: 'releases', page: params.data.page }, params.data.limit);
  const rollback = production.current ? await rollbackTarget(id, production.current.id) : null;
  return c.json({ project, production, rollback, releases: items, hasMore });
});
cliProjects.post('/:id/production/plan', requireScope('deployments:production'), async c => {
  return c.json(await planRelease(c.get('userId'), c.req.param('id'), await body(c, releaseRequest)));
});
cliProjects.post('/:id/production', requireScope('deployments:production'), updateProduction);

cliProjects.use('/:id/deployments/*', requireScope('deployments:read'));
cliProjects.use('/:id/deployments/:deploymentId/*', async (c, next) => {
  if (!z.uuid().safeParse(c.req.param('deploymentId')).success) return c.json({ error: 'Invalid deployment ID.' }, 400);
  await next();
});
cliProjects.get('/:id/deployments', list);
cliProjects.post('/:id/deployments', submit);
cliProjects.get('/:id/deployments/:deploymentId', inspect);
cliProjects.get('/:id/deployments/:deploymentId/events', c =>
  deploymentStream(c, c.get('credential').scopes.includes('logs:read')));
cliProjects.post('/:id/deployments/:deploymentId/redeploy', rebuild);
cliProjects.post('/:id/deployments/:deploymentId/cancel/plan', cancel(true));
cliProjects.post('/:id/deployments/:deploymentId/cancel', cancel(false));

import type { Handler } from 'hono';
import { z } from 'zod';
import { ServiceError } from '../errors/service-error';
import { notifyBuild } from '../integrations/aws/deployment-queue';
import { body, type CliEnv } from '../middleware/cli';
import { findDeployment, recentDeployments } from '../repositories/deployment';
import { findProjectName } from '../repositories/project';
import { cancelBuild, validateCancellation } from '../services/cancel-build';
import { cliBuild, deployRevision } from '../services/cli-deployment';
import { getDeployment } from '../services/deployment';
import { planRedeploy, redeploy } from '../services/redeploy';
import { historyQuery } from '../validators/project';

type ProjectHandler = Handler<CliEnv, '/:id'>;
type DeploymentHandler = Handler<CliEnv, '/:id/deployments/:deploymentId'>;

function allowBuild(scopes: string[], environment: 'production' | 'preview') {
  if (!scopes.includes('deployments:' + environment)) throw new ServiceError(403, 'Missing deployment permission for ' + environment + '.');
}

export const submit: ProjectHandler = async c => {
  const input = await body(c, cliBuild);
  allowBuild(c.get('credential').scopes, input.environment);
  const result = await deployRevision(c.get('userId'), c.req.param('id'), input);
  if (!result.dryRun && result.status === 'queued') await notifyBuild(result.id);
  return c.json(result, !result.dryRun && result.created ? 201 : 200);
};

export const list: ProjectHandler = async c => {
  const id = c.req.param('id');
  if (!await findProjectName(c.get('userId'), id)) throw new ServiceError(404, 'Project not found.');
  const params = historyQuery.extend({ limit: z.coerce.number().int().min(1).max(100).default(20) }).safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid deployment filters.' }, 400);
  const { limit, page } = params.data;
  const rows = await recentDeployments(id, limit + 1, (page - 1) * limit, params.data);
  return c.json({ deployments: rows.slice(0, limit), hasMore: rows.length > limit });
};

export const inspect: DeploymentHandler = async c => {
  const { id, deploymentId } = c.req.param();
  const includeLogs = c.req.query('logs') === '1';
  if (includeLogs && !c.get('credential').scopes.includes('logs:read')) {
    throw new ServiceError(403, 'Permission required: logs:read');
  }
  const item = await getDeployment(c.get('userId'), id, deploymentId, includeLogs);
  if (!item) throw new ServiceError(404, 'Deployment not found.');
  return c.json({
    id: item.id, status: item.status, projectId: id, name: item.projectName, environment: item.environment,
    repository: item.repository, commitSha: item.commitSha, branch: item.branch, framework: item.framework,
    createdAt: item.createdAt, finishedAt: item.finishedAt, failureReason: item.failureReason,
    previewUrl: item.previewUrl, productionUrl: item.production.current?.id === item.id ? item.production.url : null,
    ...(includeLogs && { buildLog: item.buildLog }),
  });
};

export const cancel = (dryRun: boolean): DeploymentHandler => async c => {
  const { id, deploymentId } = c.req.param();
  const item = await findDeployment(c.get('userId'), id, deploymentId);
  if (!item) throw new ServiceError(404, 'Deployment not found.');
  allowBuild(c.get('credential').scopes, item.environment);
  validateCancellation(item.status);
  if (dryRun) return c.json({ dryRun: true, projectId: id, id: deploymentId, environment: item.environment, status: item.status });
  await cancelBuild(c.get('userId'), id, deploymentId);
  return c.json({ id: deploymentId, status: 'canceled' });
};

export const rebuild: DeploymentHandler = async c => {
  const { id, deploymentId } = c.req.param();
  const input = await body(c, z.strictObject({
    requestId: z.uuid(), environment: z.enum(['production', 'preview']), restoreCache: z.boolean(), dryRun: z.boolean().optional(),
  }));
  allowBuild(c.get('credential').scopes, input.environment);
  const request = { ...input, deploymentId, stageOnly: false };
  if (input.dryRun) return c.json(await planRedeploy(c.get('userId'), id, request));
  const result = await redeploy(c.get('userId'), id, request);
  const queued = await findDeployment(c.get('userId'), id, result);
  if (queued?.status === 'queued') await notifyBuild(result);
  return c.json({ id: result }, 202);
};

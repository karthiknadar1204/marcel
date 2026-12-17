import type { Handler } from 'hono';
import { z } from 'zod';
import { ServiceError } from '../errors/service-error';
import { notifyBuild } from '../integrations/aws/deployment-queue';
import { body, type CliEnv } from '../middleware/cli';
import { findDeployment, recentDeployments } from '../repositories/deployment';
import { findProjectName } from '../repositories/project';
import { cancelBuild } from '../services/cancel-build';
import { cliBuild, deployRevision } from '../services/cli-deployment';
import { getDeployment } from '../services/deployment';
import { redeploy } from '../services/redeploy';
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
  const params = historyQuery.safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid deployment filters.' }, 400);
  const rows = await recentDeployments(id, 21, (params.data.page - 1) * 20, params.data);
  return c.json({ deployments: rows.slice(0, 20), hasMore: rows.length > 20 });
};

export const inspect: DeploymentHandler = async c => {
  const { id, deploymentId } = c.req.param();
  if (c.req.query('logs') === '1' && !c.get('credential').scopes.includes('logs:read')) {
    throw new ServiceError(403, 'Permission required: logs:read');
  }
  const item = await getDeployment(c.get('userId'), id, deploymentId);
  if (!item) throw new ServiceError(404, 'Deployment not found.');
  return c.json({
    id: item.id, status: item.status, projectId: id, name: item.projectName, environment: item.environment,
    repository: item.repository, commitSha: item.commitSha, branch: item.branch, framework: item.framework,
    createdAt: item.createdAt, finishedAt: item.finishedAt, failureReason: item.failureReason,
    previewUrl: item.previewUrl, productionUrl: item.production.current?.id === item.id ? item.production.url : null,
    ...(c.req.query('logs') === '1' && { buildLog: item.buildLog }),
  });
};

export const cancel: DeploymentHandler = async c => {
  const { id, deploymentId } = c.req.param();
  const item = await findDeployment(c.get('userId'), id, deploymentId);
  if (!item) throw new ServiceError(404, 'Deployment not found.');
  allowBuild(c.get('credential').scopes, item.environment);
  await cancelBuild(c.get('userId'), id, deploymentId);
  return c.json({ id: deploymentId, status: 'canceled' });
};

export const rebuild: DeploymentHandler = async c => {
  const { id, deploymentId } = c.req.param();
  const input = await body(c, z.strictObject({
    requestId: z.uuid(), environment: z.enum(['production', 'preview']), restoreCache: z.boolean(),
  }));
  allowBuild(c.get('credential').scopes, input.environment);
  const result = await redeploy(c.get('userId'), id, { ...input, deploymentId, stageOnly: false });
  const queued = await findDeployment(c.get('userId'), id, result);
  if (queued?.status === 'queued') await notifyBuild(result);
  return c.json({ id: result }, 202);
};

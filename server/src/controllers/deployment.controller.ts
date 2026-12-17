import { cancelBuild } from '../services/cancel-build';
import { notifyBuild } from '../integrations/aws/deployment-queue';
import type { Handler } from 'hono';
import { z } from 'zod';
import type { SessionEnv } from '../middleware/session';
import { getDeployment, queueDeployment } from '../services/deployment';
import { changeRelease } from '../services/release';
import { deploymentRequest, releaseRequest } from '../validators/deployment';

export const updateProduction: Handler<SessionEnv, '/:id'> = async c => {
  const input = releaseRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Invalid production action.' }, 400);
  const result = await changeRelease(c.get('userId'), c.req.param('id'), input.data);
  if (result.queued) await notifyBuild(result.id);
  return c.json(result, result.queued ? 202 : 200);
};

export const createDeployment: Handler<SessionEnv, '/:id'> = async c => {
  const input = deploymentRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Invalid deployment request.' }, 400);
  const result = await queueDeployment(c.get('userId'), c.req.param('id'), input.data);
  await notifyBuild(result.deployment.id);
  return c.json(result.deployment, result.created ? 201 : 200);
};

export const cancelDeployment: Handler<SessionEnv, '/:id/deployments/:deploymentId/cancel'> = async c => {
  const { id, deploymentId } = c.req.param();
  if (!z.uuid().safeParse(deploymentId).success) return c.json({ error: 'Deployment not found.' }, 404);
  await cancelBuild(c.get('userId'), id, deploymentId);
  return c.json({ id: deploymentId, status: 'canceled' });
};

export const deploymentDetails: Handler<SessionEnv, '/:id/deployments/:deploymentId'> = async c => {
  const { id, deploymentId } = c.req.param();
  if (!z.uuid().safeParse(deploymentId).success) return c.json({ error: 'Deployment not found.' }, 404);
  const deployment = await getDeployment(c.get('userId'), id, deploymentId, true);
  return deployment ? c.json(deployment) : c.json({ error: 'Deployment not found.' }, 404);
};

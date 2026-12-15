import type { Handler } from 'hono';
import { notifyBuild } from '../integrations/aws/deployment-queue';
import type { SessionEnv } from '../middleware/session';
import { saveBuildSettings } from '../services/build-settings';
import { redeploy } from '../services/redeploy';
import { redeployRequest, settingsRequest } from '../validators/build';

export const configureBuild: Handler<SessionEnv, '/:id'> = async c => {
  const input = settingsRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Check the commands, output directory and build limits.' }, 400);
  await saveBuildSettings(c.get('userId'), c.req.param('id'), input.data);
  return c.json({ saved: true });
};

export const rebuild: Handler<SessionEnv, '/:id'> = async c => {
  const input = redeployRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Check the deployment and environment.' }, 400);
  const id = await redeploy(c.get('userId'), c.req.param('id'), input.data);
  await notifyBuild(id);
  return c.json({ id }, 202);
};

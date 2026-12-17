import { cliProjects } from './cli-project.routes';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { requireSession } from '../middleware/session';
import { findProjectName } from '../repositories/project';
import { projectBodyLimit, projectErrorHandler, validateMutation } from '../middleware/project';
import { body, limitAttempts, requireCredential, requireScope, type CliEnv } from '../middleware/cli';
import { deviceDecision, deviceRequest, missingDependency, permissions } from '../validators/cli-grant';
import { decideDevice, exchangeDevice, issueAgentToken, listTokens, requestDevice, revokeToken } from '../services/cli-auth';

export const cliRoutes = new Hono<CliEnv>();
cliRoutes.onError(projectErrorHandler);
const defaultLimit = bodyLimit({ maxSize: 8192 });
cliRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  await next();
}, (c, next) => c.req.path.endsWith('/environment') ? projectBodyLimit(c, next) : defaultLimit(c, next), validateMutation);

cliRoutes.get('/health', c => c.json({ version: 1 }));
cliRoutes.post('/device', limitAttempts(12), async c => {
  const input = await body(c, deviceRequest);
  const error = input.scopes && missingDependency(input.scopes);
  if (error) return c.json({ error }, 400);
  return c.json(await requestDevice(input));
});
cliRoutes.post('/device/decision', requireSession('Sign in to Marcel.'), limitAttempts(10), async c => {
  if (c.req.header('Origin') !== new URL(process.env.BETTER_AUTH_URL!).origin) return c.json({ error: 'Invalid origin.' }, 403);
  return c.json(await decideDevice(c.get('userId'), await body(c, deviceDecision)));
});
cliRoutes.post('/device/token', limitAttempts(120), async c => {
  const { device } = await body(c, z.strictObject({ device: z.string().regex(/^[\w-]{43}$/) }));
  return c.json(await exchangeDevice(device));
});

cliRoutes.use('*', requireCredential);
cliRoutes.get('/me', c => {
  const { workspace, id, expiresAt, scopes, projectId } = c.get('credential');
  return c.json({ workspace, id, expiresAt, scopes, projectId });
});
cliRoutes.post('/logout', async c => c.json(await revokeToken(c.get('userId'), c.get('credential').id)));
cliRoutes.use('/tokens/*', requireScope('tokens:manage'));
cliRoutes.get('/tokens', async c => c.json(await listTokens(c.get('userId'))));
cliRoutes.post('/tokens', async c => {
  const input = await body(c, z.strictObject({
    name: z.string().trim().min(1).max(64).regex(/^[^\p{Cc}]+$/u), projectId: z.uuid(),
    days: z.int().min(1).max(90), scopes: permissions, dryRun: z.boolean().optional(),
  }));
  if (input.scopes.some(scope => !c.get('credential').scopes.includes(scope))) {
    return c.json({ error: 'Cannot grant permissions beyond this sign-in.' }, 403);
  }
  const error = missingDependency(input.scopes);
  if (error) return c.json({ error }, 400);
  if (input.dryRun) {
    if (!await findProjectName(c.get('userId'), input.projectId)) return c.json({ error: 'Project not found.' }, 404);
    return c.json(input);
  }
  return c.json(await issueAgentToken(c.get('userId'), input.name, input.scopes, input.projectId, input.days), 201);
});
cliRoutes.post('/tokens/:tokenId/revoke', async c => {
  const id = c.req.param('tokenId');
  if (!z.uuid().safeParse(id).success) return c.json({ error: 'Invalid token ID.' }, 400);
  return c.json(await revokeToken(c.get('userId'), id));
});

cliRoutes.route('/projects', cliProjects);

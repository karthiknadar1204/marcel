import { cliProjects } from './cli-project.routes';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { requireSession } from '../middleware/session';
import { projectBodyLimit, projectErrorHandler, validateMutation } from '../middleware/project';
import { body, limitAttempts, requireCredential, requireScope, type CliEnv } from '../middleware/cli';
import { agentScopes, decideDevice, exchangeDevice, issueAgentToken, listTokens, requestDevice, revokeToken } from '../services/cli-auth';

export const cliRoutes = new Hono<CliEnv>();
cliRoutes.onError(projectErrorHandler);
const defaultLimit = bodyLimit({ maxSize: 8192 });
cliRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  await next();
}, (c, next) => c.req.path.endsWith('/environment') ? projectBodyLimit(c, next) : defaultLimit(c, next), validateMutation);

cliRoutes.get('/health', c => c.json({ version: 1 }));
cliRoutes.post('/device', limitAttempts(12), async c => {
  const { projectId } = await body(c, z.strictObject({ projectId: z.uuid().optional() }));
  return c.json(await requestDevice(projectId));
});
cliRoutes.post('/device/decision', requireSession('Sign in to Marcel.'), limitAttempts(10), async c => {
  if (c.req.header('Origin') !== new URL(process.env.BETTER_AUTH_URL!).origin) return c.json({ error: 'Invalid origin.' }, 403);
  const input = await body(c, z.strictObject({
    code: z.string().trim().toUpperCase().transform(value => value.replace('-', '')).pipe(z.string().regex(/^[A-Z2-9]{8}$/)),
    decision: z.enum(['approve', 'production', 'domains', 'production-domains', 'deny']), projectId: z.uuid().optional(),
  }));
  return c.json(await decideDevice(c.get('userId'), input.code, input.decision, input.projectId));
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
    days: z.int().min(1).max(90), scopes: z.array(z.enum(agentScopes)).min(1).max(agentScopes.length),
  }));
  if (input.scopes.some(scope => !c.get('credential').scopes.includes(scope))) {
    return c.json({ error: 'Cannot grant permissions beyond this sign-in.' }, 403);
  }
  if (input.scopes.some(scope => scope === 'deployments:preview' || scope === 'deployments:production') &&
      (!input.scopes.includes('projects:read') || !input.scopes.includes('deployments:read'))) {
    return c.json({ error: 'Deploy tokens also need projects:read and deployments:read.' }, 400);
  }
  if (input.scopes.includes('environment:write') && !input.scopes.includes('environment:read')) {
    return c.json({ error: 'Variable changes also need environment:read.' }, 400);
  }
  if (input.scopes.includes('analytics:write') && !input.scopes.includes('analytics:read')) {
    return c.json({ error: 'Analytics setup also needs analytics:read.' }, 400);
  }
  if (input.scopes.includes('domains:write') && !input.scopes.includes('domains:read')) {
    return c.json({ error: 'Domain changes also need domains:read.' }, 400);
  }
  return c.json(await issueAgentToken(c.get('userId'), input.name, input.scopes, input.projectId, input.days), 201);
});
cliRoutes.post('/tokens/:tokenId/revoke', async c => {
  const id = c.req.param('tokenId');
  if (!z.uuid().safeParse(id).success) return c.json({ error: 'Invalid token ID.' }, 400);
  return c.json(await revokeToken(c.get('userId'), id));
});

cliRoutes.route('/projects', cliProjects);

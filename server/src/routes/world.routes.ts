import { upgradeWebSocket } from '@hono/bun';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import * as world from '../controllers/world.controller';
import { validateMutation } from '../middleware/project';
import { requireSession, type SessionEnv } from '../middleware/session';
import { limitRequests, worldError, worldRequest } from '../middleware/world';
import { liveEvents } from '../services/world-live';
import { district } from '../validators/world';

export const worldRoutes = new Hono<SessionEnv>();
worldRoutes.onError(worldError);
worldRoutes.get('/live', limitRequests(60), async (c, next) => {
  if (c.req.header('Origin') !== new URL(process.env.BETTER_AUTH_URL!).origin) return c.text('Invalid origin.', 403);
  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') return c.text('WebSocket required.', 426);
  const room = district.safeParse(Number(c.req.query('district') ?? 0));
  if (!room.success) return c.text('Unknown district.', 400);
  return upgradeWebSocket(() => liveEvents(room.data))(c, next);
});

const signedIn = requireSession('Sign in to save your world.');
worldRoutes.use('*', worldRequest, validateMutation, bodyLimit({
  maxSize: 128 * 1024,
  onError: c => c.json({ error: 'World data exceeds 128 KB.' }, 413),
}));
worldRoutes.get('/', world.getWorld);
worldRoutes.get('/studios/:slug/banner', world.studioBanner);
worldRoutes.post('/studios/:slug/event', limitRequests(240), world.recordEvent);
worldRoutes.put('/me', signedIn, limitRequests(120), world.updatePlayer);
worldRoutes.post('/studios', signedIn, limitRequests(12), world.addStudio);
worldRoutes.patch('/studios/:slug', signedIn, limitRequests(60), world.editStudio);
worldRoutes.delete('/studios/:slug', signedIn, limitRequests(30), world.removeStudio);
worldRoutes.put('/studios/:slug/verify', signedIn, limitRequests(12), world.verifyStudio);

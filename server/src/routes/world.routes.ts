import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import * as world from '../controllers/world.controller';
import { validateMutation } from '../middleware/project';
import { requireSession } from '../middleware/session';
import { limitRequests, worldError, worldIdentity, worldRequest, type WorldEnv } from '../middleware/world';
import { upgrade } from '../services/world-live';
import { district, room } from '../validators/world';

export const worldRoutes = new Hono<WorldEnv>();
worldRoutes.onError(worldError);
worldRoutes.get('/live', limitRequests(60), c => {
  if (c.req.header('Origin') !== new URL(process.env.BETTER_AUTH_URL!).origin) return c.text('Invalid origin.', 403);
  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') return c.text('WebSocket required.', 426);
  const sector = district.safeParse(Number(c.req.query('district') ?? 0));
  const interior = room.safeParse(c.req.query('room') ?? '');
  if (!sector.success || !interior.success) return c.text('Unknown district or room.', 400);
  const spectator = c.req.query('watch') === '1';
  if (spectator && (interior.data || sector.data !== 0)) return c.text('Only city streets are broadcast.', 400);
  if (!c.env?.upgrade || !upgrade(c.env, c.req.raw, sector.data, interior.data, spectator)) return c.text('Could not upgrade request.', 400);
  return new Response(null);
});

const signedIn = requireSession('Sign in to save your world.');
worldRoutes.use('*', worldRequest, validateMutation, bodyLimit({
  maxSize: 128 * 1024,
  onError: c => c.json({ error: 'World data exceeds 128 KB.' }, 413),
}));
worldRoutes.get('/', worldIdentity, world.getWorld);
worldRoutes.get('/records', limitRequests(60), world.getRecords);
worldRoutes.get('/weeks/:date/banner', world.winnerBanner);
worldRoutes.get('/studios/:slug/banner', world.studioBanner);
worldRoutes.get('/studios/:slug/art/:index', world.studioArt);
worldRoutes.get('/designs/:slug/banner', worldIdentity, world.designBanner);
worldRoutes.post('/studios/:slug/event', limitRequests(240), world.recordEvent);
worldRoutes.put('/me', signedIn, limitRequests(120), world.updatePlayer);
worldRoutes.post('/studios', worldIdentity, limitRequests(12), world.addStudio);
worldRoutes.patch('/studios/:slug', worldIdentity, limitRequests(60), world.editStudio);
worldRoutes.delete('/studios/:slug', worldIdentity, limitRequests(30), world.removeStudio);
worldRoutes.post('/studios/:slug/vote', worldIdentity, limitRequests(120), world.upvoteStudio);
worldRoutes.post('/studios/:slug/resubmit', worldIdentity, limitRequests(12), world.resubmitStudio);

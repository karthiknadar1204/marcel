import { upgradeWebSocket } from '@hono/bun';
import { Hono } from 'hono';
import type { SessionEnv } from '../middleware/session';
import { limitRequests, worldError } from '../middleware/world';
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

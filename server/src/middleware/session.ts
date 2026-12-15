import type { MiddlewareHandler } from 'hono';
import { auth } from '../config/auth';

export type SessionEnv = { Variables: { userId: string } };

export function requireSession(message: string): MiddlewareHandler<SessionEnv> {
  return async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: message }, 401);
    c.set('userId', session.user.id);
    await next();
  };
}

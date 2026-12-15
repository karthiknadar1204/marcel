import { createHash, randomBytes } from 'node:crypto';
import { getCookie, setCookie } from 'hono/cookie';
import { auth } from '../config/auth';
import type { Member } from '../services/world';
import type { Identity } from '../repositories/world-directory';
import type { ErrorHandler, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ServiceError } from '../errors/service-error';
import { slug } from '../validators/world';
import type { WorldServer } from '../services/world-live';
import type { SessionEnv } from './session';

export type WorldEnv = SessionEnv & {
  Bindings: WorldServer;
  Variables: { identity: Identity; voter: string; member: Member | null };
};

export const worldIdentity: MiddlewareHandler<WorldEnv> = async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  const userId = session?.user.id;
  let key = getCookie(c, 'marcel-world-key');
  if (!userId && (!key || !/^[a-f0-9]{64}$/.test(key))) {
    if (c.req.method !== 'GET') return c.json({ error: 'Open the world before submitting a project.' }, 401);
    key = randomBytes(32).toString('hex');
    setCookie(c, 'marcel-world-key', key, {
      httpOnly: true, sameSite: 'Lax', path: '/api/world', maxAge: 31536000,
      secure: new URL(process.env.BETTER_AUTH_URL!).protocol === 'https:',
    });
  }
  const voter = createHash('sha256').update(userId ? 'account:' + userId : 'guest:' + key).digest('hex');
  c.set('identity', userId ? { ownerId: userId, guestKey: null } : { ownerId: null, guestKey: voter });
  if (userId) c.set('userId', userId);
  c.set('voter', voter);
  c.set('member', session?.user ?? null);
  await next();
};

export function limitRequests(limit: number): MiddlewareHandler<WorldEnv> {
  const requests = new Map<string, number>();
  let reset = 0;
  return async (c, next) => {
    const now = performance.now();
    if (now >= reset) {
      requests.clear();
      reset = now + 60_000;
    }
    const key = c.get('userId') || c.env?.requestIP?.(c.req.raw)?.address || 'local';
    const count = (requests.get(key) ?? 0) + 1;
    if (count > limit) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
    requests.set(key, count);
    await next();
  };
}

export const worldRequest: MiddlewareHandler<WorldEnv> = async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  const value = c.req.param('slug');
  if (value && !slug.safeParse(value).success) return c.json({ error: 'Studio not found.' }, 404);
  await next();
};

export const worldError: ErrorHandler<WorldEnv> = (error, c) => {
  if (error instanceof ServiceError || error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  const cause = error.cause ?? error;
  if (cause instanceof Error && 'code' in cause && cause.code === '23503') {
    return c.json({ error: 'Studio or project no longer available.' }, 404);
  }
  if (cause instanceof Error && 'code' in cause && cause.code === '23505') {
    if ('constraint' in cause && cause.constraint === 'world_studios_slot_key') {
      return c.json({ error: 'This plot just filled. Try again.' }, 409);
    }
    if ('constraint' in cause && ['world_studios_domain', 'world_studios_url_key'].includes(String(cause.constraint))) {
      return c.json({ error: 'This domain already has a studio.' }, 409);
    }
    return c.json({ error: 'This project already has a studio.' }, 409);
  }
  console.error('World request failed', c.req.method, error.name, cause instanceof Error ? cause.name : 'unknown');
  return c.json({ error: 'Unable to access the world right now. Please try again.' }, 500);
};

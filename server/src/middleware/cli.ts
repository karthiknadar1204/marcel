import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { z } from 'zod';
import { authenticate, type CliScope } from '../services/cli-auth';
import type { SessionEnv } from './session';

export type CliEnv = SessionEnv & { Bindings: { requestIP?: (request: Request) => { address: string } | null }; Variables: { credential: Awaited<ReturnType<typeof authenticate>> } };

export const requireCredential: MiddlewareHandler<CliEnv> = async (c, next) => {
  const token = /^Bearer (mcl_[A-Za-z0-9_-]{43})$/.exec(c.req.header('Authorization') ?? '')?.[1];
  const credential = token && await authenticate(token);
  if (!credential) return c.json({ error: 'Sign in with marcel login or supply a valid MARCEL_TOKEN.' }, 401);
  c.set('userId', credential.userId);
  c.set('credential', credential);
  await next();
};

export function requireScope(scope: CliScope): MiddlewareHandler<CliEnv> {
  return async (c, next) => {
    const { scopes, projectId } = c.get('credential');
    if (projectId && projectId !== c.req.param('id')) return c.json({ error: 'Token belongs to another project.' }, 403);
    if (!scopes.includes(scope)) return c.json({ error: 'Permission required: ' + scope }, 403);
    await next();
  };
}

export async function body<T>(c: Context, schema: z.ZodType<T>) {
  const result = schema.safeParse(await c.req.json().catch(() => null));
  if (!result.success) throw new HTTPException(400, { message: 'Invalid request. Check ' + (result.error.issues[0]?.path.join('.') || 'parameters') + '.' });
  return result.data;
}

const limits = new Map<string, { count: number; end: number }>();

export function limitAttempts(limit: number): MiddlewareHandler<CliEnv> {
  return async (c, next) => {
    const now = Date.now();
    const ip = c.env?.requestIP?.(c.req.raw)?.address ?? 'local';
    const key = c.req.path + ':' + (c.get('userId') || ip);
    if (limits.size > 500) for (const [id, bucket] of limits) if (bucket.end <= now) limits.delete(id);
    const previous = limits.get(key);
    const bucket = previous && previous.end > now ? previous : { count: 0, end: now + 60_000 };
    limits.set(key, bucket);
    if (++bucket.count > limit) return c.json({ error: 'Too many attempts. Retry in a minute.' }, 429);
    await next();
  };
}

import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { ServiceError } from '../errors/service-error';
import type { SessionEnv } from './session';

export const validateMutation: MiddlewareHandler<SessionEnv> = async (c, next) => {
  if (c.req.method === 'GET') return next();
  const origin = c.req.header('Origin');
  if (origin && origin !== new URL(process.env.BETTER_AUTH_URL!).origin) return c.json({ error: 'Invalid origin.' }, 403);
  if (c.req.header('Content-Type')?.split(';')[0] !== 'application/json') return c.json({ error: 'Expected JSON.' }, 415);
  await next();
};

export const validateProjectId: MiddlewareHandler<SessionEnv> = async (c, next) => {
  if (!z.uuid().safeParse(c.req.param('id')).success) return c.json({ error: 'Project not found.' }, 404);
  await next();
};

export const projectBodyLimit = bodyLimit({
  maxSize: 512 * 1024,
  onError: c => c.json({ error: 'Project settings exceed 512 KB.' }, 413),
});

export function projectErrorHandler<E extends SessionEnv>(error: Error, c: Context<E>) {
  if (error instanceof ServiceError || error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  const cause = error.cause;
  if (cause instanceof Error && 'code' in cause && cause.code === '23505') {
    return c.json({ error: 'This workspace already uses that project name or repository directory.' }, 409);
  }
  console.error('Project request failed', c.req.method, error.name, cause?.constructor?.name,
    cause && typeof cause === 'object' && 'code' in cause ? cause.code : 'unknown');
  return c.json({ error: 'Unable to access project data. Try again.' }, 500);
}

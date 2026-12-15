import type { Handler } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import type { SessionEnv } from '../middleware/session';
import { listen } from '../repositories/deployment-events';
import { findProjectName } from '../repositories/project';
import { requestDetails, runtimePage } from '../repositories/runtime';
import { runtimeQuery } from '../validators/runtime';

export const runtime: Handler<SessionEnv, '/:id/runtime'> = async c => {
  const user = c.get('userId');
  const { id } = c.req.param();
  const query = runtimeQuery.safeParse(c.req.query());
  if (!query.success) return c.json({ error: 'Invalid request filters.' }, 400);
  if (!await findProjectName(user, id)) return c.body(null, 404);
  return c.json(await runtimePage(user, id, query.data));
};

export const runtimeDetails: Handler<SessionEnv, '/:id/runtime/:request'> = async c => {
  const { id, request } = c.req.param();
  if (!z.guid().safeParse(request).success) return c.body(null, 404);
  const record = await requestDetails(c.get('userId'), id, request);
  return record ? c.json(record) : c.body(null, 404);
};

export const runtimeEvents: Handler<SessionEnv, '/:id/runtime/events'> = async c => {
  const { id } = c.req.param();
  if (!await findProjectName(c.get('userId'), id)) return c.body(null, 404);
  c.header('X-Accel-Buffering', 'no');
  return streamSSE(c, async stream => {
    let stop!: () => void;
    const closed = new Promise<void>(resolve => { stop = resolve; });
    stream.onAbort(stop);
    const refresh = () => { void stream.writeSSE({ data: 'refresh' }).catch(stop); };
    const client = await listen(id, refresh, stop);
    const heartbeat = setInterval(() => { void stream.write(': heartbeat\n\n').catch(stop); }, 12000);
    const renew = setTimeout(stop, 240000);
    try {
      refresh();
      await closed;
    } finally {
      clearTimeout(renew);
      clearInterval(heartbeat);
      await client.end();
    }
  }, () => console.warn('Runtime stream interrupted', id));
};

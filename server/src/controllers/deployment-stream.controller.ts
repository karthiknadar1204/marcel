import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import type { SessionEnv } from '../middleware/session';
import { findDeployment } from '../repositories/deployment';
import { eventsAfter } from '../repositories/deployment-events';
import { listen } from '../repositories/notifications';

export async function deploymentStream<E extends SessionEnv>(c: Context<E, '/:id/deployments/:deploymentId/events'>, includeLogs: boolean) {
  const { id, deploymentId } = c.req.param();
  const cursor = Number(c.req.header('Last-Event-ID') ?? 0);
  if (!Number.isSafeInteger(cursor) || cursor < 0) return c.body(null, 400);
  if (!z.uuid().safeParse(deploymentId).success || !await findDeployment(c.get('userId'), id, deploymentId)) {
    return c.body(null, 404);
  }
  c.header('X-Accel-Buffering', 'no');
  return streamSSE(c, async stream => {
    let sequence = cursor;
    let dirty = true;
    let closed = false;
    let wake: (() => void) | undefined;
    const notify = () => { dirty = true; wake?.(); };
    const stop = () => { closed = true; wake?.(); };
    stream.onAbort(stop);
    const client = await listen(deploymentId, notify, stop);
    const heartbeat = setInterval(() => { void stream.write(': heartbeat\n\n').catch(stop); }, 12000);
    try {
      while (!closed) {
        if (!dirty) await new Promise<void>(resolve => { wake = resolve; });
        if (closed) break;
        dirty = false;
        for (const event of await eventsAfter(deploymentId, sequence)) {
          sequence = event.sequence;
          await stream.writeSSE({ id: String(sequence), data: JSON.stringify(includeLogs ? event : { ...event, message: null }) });
          if (['ready', 'failed', 'canceled'].includes(event.status)) return;
        }
      }
    } finally {
      clearInterval(heartbeat);
      await client.end();
    }
  }, () => console.warn('Deployment stream interrupted', deploymentId));
};

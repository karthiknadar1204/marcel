import { scheduleDomainChecks } from '../workers/domain-checks';
import type { Handler } from 'hono';
import type { SessionEnv } from '../middleware/session';
import { manageDomain } from '../services/domain';
import { domainRequest } from '../validators/domain';

export const changeDomain: Handler<SessionEnv, '/:id'> = async c => {
  const input = domainRequest.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'Enter a domain like example.com or www.example.com, without a protocol or path.' }, 400);
  if (input.data.action === 'check') scheduleDomainChecks();
  const id = await manageDomain(c.get('userId'), c.req.param('id'), input.data);
  if (input.data.action === 'remove') scheduleDomainChecks();
  return c.json({ saved: true, id });
};

import type { Handler } from 'hono';
import { z } from 'zod';
import { GitHubError } from '../integrations/github/client';
import { findInstallation, repositoryAccess, repositoryList, selectAccount } from '../services/github';

const continuation = z.object({
  account: z.string().regex(/^\d{1,24}$/),
  page: z.coerce.number().int().min(2).max(10000),
});

export const repositories: Handler = async c => {
  const access = await repositoryAccess(c.req.raw.headers, c.req.query('account'));
  return c.json(access, access.status === 'account_missing' ? 404 : 200);
};

export const repositoryPage: Handler = async c => {
  const params = continuation.safeParse({ account: c.req.query('account'), page: c.req.param('page') });
  if (!params.success) return c.json({ error: 'Invalid repository page.' }, 400);
  const selected = await selectAccount(c.req.raw.headers, params.data.account);
  if (selected.status !== 'selected') return c.json({ status: selected.status }, 403);
  const batch = await repositoryList(selected.token, params.data.page);
  return c.json(batch);
};

export const installation: Handler = async c => {
  const selected = await selectAccount(c.req.raw.headers, c.req.query('account'));
  if (selected.status !== 'selected') return c.json({ status: selected.status }, 404);
  const { token, active, slug } = selected;
  if (!token) return c.json({ status: 'reconnect' }, 403);
  try {
    const installation = await findInstallation(token, slug, undefined);
    return c.json({ accountId: active.accountId, slug, installed: installation !== null });
  } catch (error) {
    if (error instanceof GitHubError && error.limited) return c.json({ status: 'rate_limited' }, 429);
    if (error instanceof GitHubError && error.status === 401) return c.json({ status: 'reconnect' }, 403);
    return c.json({ status: 'unavailable' }, 502);
  }
};

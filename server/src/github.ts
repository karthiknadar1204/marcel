import { Hono } from 'hono';
import { z } from 'zod';
import { auth, githubApp } from './auth';
import type { Repository, RepositoryAccess } from '../../shared/github';

class GitHubError extends Error {
  constructor(readonly status: number, readonly limited: boolean) {
    super('GitHub request failed');
  }
}

const repositoryPage = z.array(z.object({
  id: z.int().positive(), full_name: z.string(), default_branch: z.string(), private: z.boolean(),
}));

async function accessibleRepositories(accessToken: string) {
  const repositories = new Map<number, Repository>();
  let more = true;
  for (let page = 1; more; page++) {
    const response = await fetch(`https://api.github.com/user/repos?sort=pushed&direction=desc&per_page=100&page=${page}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Marcel' },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const limited = response.status === 429 || response.headers.has('retry-after') || response.headers.get('x-ratelimit-remaining') === '0';
      throw new GitHubError(response.status, limited);
    }
    for (const repo of repositoryPage.parse(await response.json())) {
      repositories.set(repo.id, { id: repo.id, fullName: repo.full_name, defaultBranch: repo.default_branch, private: repo.private });
    }
    more = response.headers.get('link')?.includes('rel="next"') ?? false;
  }
  return [...repositories.values()];
}

async function repositoryAccess(headers: Headers): Promise<RepositoryAccess> {
  if (!githubApp) return { status: 'unconfigured' };
  const accounts = await auth.api.listUserAccounts({ headers });
  const [account] = accounts
    .filter(account => account.providerId === 'github')
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  if (!account) return { status: 'connect' };

  const tokens = await auth.api.getAccessToken({ headers, body: { accountId: account.id } }).catch(() => null);
  if (!tokens?.accessToken) return { status: 'reconnect' };
  try {
    const repositories = await accessibleRepositories(tokens.accessToken);
    return { status: 'ready', installURL: `https://github.com/apps/${githubApp.slug}/installations/new`, repositories };
  } catch (error) {
    if (error instanceof GitHubError && error.limited) return { status: 'rate_limited' };
    if (error instanceof GitHubError && error.status === 401) return { status: 'reconnect' };
    return { status: 'unavailable' };
  }
}

export const githubRoutes = new Hono().get('/repositories', async c => {
  c.header('Cache-Control', 'private, no-store');
  const headers = c.req.raw.headers;
  if (!await auth.api.getSession({ headers })) return c.json({ error: 'Sign in required' }, 401);
  return c.json(await repositoryAccess(headers));
});

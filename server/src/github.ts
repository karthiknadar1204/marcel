import { Hono } from 'hono';
import { z } from 'zod';
import { auth, githubApp } from './auth';
import type { GitHubAccount, Repository, RepositoryAccess } from './github-types';

export class GitHubError extends Error {
  constructor(readonly status: number, readonly limited: boolean) {
    super('GitHub request failed');
  }
}

export const repositoryData = z.object({
  id: z.int().positive(), full_name: z.string(), default_branch: z.string(), private: z.boolean(),
});
const repositoryPage = z.array(repositoryData);

export async function githubRequest(path: string, accessToken?: string) {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: { ...(accessToken && { Authorization: `Bearer ${accessToken}` }), Accept: 'application/vnd.github+json', 'User-Agent': 'Marcel' },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const limited = response.status === 429 || response.headers.has('retry-after') || response.headers.get('x-ratelimit-remaining') === '0';
    throw new GitHubError(response.status, limited);
  }
  return response;
}

const profile = z.object({ login: z.string().min(1) });

async function githubAccount(id: string, accessToken: string | undefined): Promise<GitHubAccount> {
  try {
    const response = await githubRequest(`/user/${encodeURIComponent(id)}`, accessToken);
    const { login } = profile.parse(await response.json());
    return { id, label: `@${login}` };
  } catch {
    return { id, label: `GitHub account #${id}` };
  }
}

async function loadRepositories(token: string, page: number) {
  const response = await githubRequest(`/user/repos?sort=pushed&direction=desc&per_page=100&page=${page}`, token);
  const repositories = repositoryPage.parse(await response.json()).map(repo => ({
    id: repo.id, fullName: repo.full_name, defaultBranch: repo.default_branch, private: repo.private,
  }));
  return { repositories, more: response.headers.get('link')?.includes('rel="next"') ?? false };
}

async function findRepository(token: string, id: number): Promise<Repository | undefined> {
  for (let page = 1; ; page++) {
    const { repositories, more } = await loadRepositories(token, page);
    const match = repositories.find(repo => repo.id === id);
    if (match || !more) return match;
  }
}

async function repositoryList(token: string | undefined, page: number) {
  if (!token) return { status: 'reconnect' } as const;
  try {
    return { status: 'ready', ...await loadRepositories(token, page) } as const;
  } catch (error) {
    if (error instanceof GitHubError && error.limited) return { status: 'rate_limited' } as const;
    if (error instanceof GitHubError && error.status === 401) return { status: 'reconnect' } as const;
    return { status: 'unavailable' } as const;
  }
}

export async function selectAccount(headers: Headers, requestedId: string | undefined) {
  if (!githubApp) return { status: 'unconfigured' } as const;
  const accounts = (await auth.api.listUserAccounts({ headers }))
    .filter(account => account.providerId === 'github')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  if (!accounts.length && requestedId === undefined) return { status: 'connect' } as const;
  const active = requestedId === undefined ? accounts[0] : accounts.find(account => account.accountId === requestedId);
  if (!active) return { status: 'account_missing' } as const;

  const tokens = await auth.api.getAccessToken({ headers, body: { accountId: active.id } }).catch(() => null);
  return { status: 'selected', token: tokens?.accessToken, active, accounts, slug: githubApp.slug } as const;
}

async function repositoryAccess(headers: Headers, requestedId: string | undefined): Promise<RepositoryAccess> {
  const selected = await selectAccount(headers, requestedId);
  if (selected.status !== 'selected') return selected;
  const { active, accounts, token } = selected;
  const [choices, listing] = await Promise.all([
    Promise.all(accounts.map(account => githubAccount(account.accountId, token))),
    repositoryList(token, 1),
  ]);
  return { ...listing, selection: { activeId: active.accountId, accounts: choices } };
}

export const githubRoutes = new Hono();

githubRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  if (!await auth.api.getSession({ headers: c.req.raw.headers })) return c.json({ error: 'Sign in required' }, 401);
  await next();
});

githubRoutes.get('/repositories', async c => {
  const access = await repositoryAccess(c.req.raw.headers, c.req.query('account'));
  return c.json(access, access.status === 'account_missing' ? 404 : 200);
});

const continuation = z.object({
  account: z.string().regex(/^\d{1,24}$/),
  page: z.coerce.number().int().min(2).max(10000),
});

githubRoutes.get('/repositories/:page', async c => {
  const params = continuation.safeParse({ account: c.req.query('account'), page: c.req.param('page') });
  if (!params.success) return c.json({ error: 'Invalid repository page.' }, 400);
  const selected = await selectAccount(c.req.raw.headers, params.data.account);
  if (selected.status !== 'selected') return c.json({ status: selected.status }, 403);
  const batch = await repositoryList(selected.token, params.data.page);
  return c.json(batch);
});

const installationPage = z.object({
  installations: z.array(z.object({
    id: z.int().positive(), account: profile.nullable(), app_slug: z.string(),
    suspended_at: z.string().nullable(), permissions: z.object({ contents: z.string().optional() }),
  })),
});

async function findInstallation(token: string, slug: string, owner: string | undefined) {
  for (let page = 1; ; page++) {
    const response = await githubRequest(`/user/installations?per_page=100&page=${page}`, token);
    const { installations } = installationPage.parse(await response.json());
    const installation = installations.find(item =>
      item.app_slug === slug && !item.suspended_at && item.account &&
      (item.permissions.contents === 'read' || item.permissions.contents === 'write') &&
      (owner === undefined || item.account.login.toLowerCase() === owner)
    );
    if (installation) return installation.id;
    if (!response.headers.get('link')?.includes('rel="next"')) return null;
  }
}

githubRoutes.get('/installation', async c => {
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
});

async function verifyInstallation(token: string, installationId: number, repositoryId: number) {
  for (let page = 1; ; page++) {
    const result = await githubRequest(`/user/installations/${installationId}/repositories?per_page=100&page=${page}`, token);
    const { repositories } = z.object({ repositories: repositoryPage }).parse(await result.json());
    if (repositories.some(item => item.id === repositoryId)) return installationId;
    if (!result.headers.get('link')?.includes('rel="next"')) return null;
  }
}

export async function resolveRepository(headers: Headers, accountId: string, repositoryId: number) {
  const selected = await selectAccount(headers, accountId);
  if (selected.status !== 'selected') return { error: 'Choose a connected GitHub account.', status: 403 } as const;
  const { token } = selected;
  if (!token) return { error: 'Reconnect your GitHub account.', status: 403 } as const;

  try {
    const repo = await findRepository(token, repositoryId);
    if (!repo) return { error: 'This repository is no longer available.', status: 404 } as const;
    const owner = repo.fullName.split('/')[0]!.toLowerCase();
    const installationId = await findInstallation(token, selected.slug, owner);
    const githubInstallationId = installationId && await verifyInstallation(token, installationId, repo.id);
    if (repo.private && !githubInstallationId) {
      return { error: 'Grant Marcel access to this private repository on GitHub.', status: 403 } as const;
    }
    return { repo, githubInstallationId, token };
  } catch (error) {
    if (error instanceof GitHubError && error.limited) return { error: 'GitHub rate limit reached. Try again later.', status: 429 } as const;
    if (error instanceof GitHubError && error.status === 401) return { error: 'Reconnect your GitHub account.', status: 403 } as const;
    return { error: 'Could not verify repository access with GitHub. Try again.', status: 502 } as const;
  }
}

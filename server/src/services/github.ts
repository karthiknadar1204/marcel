import { z } from 'zod';
import { ServiceError } from '../errors/service-error';
import { auth, githubApp } from '../config/auth';
import type { GitHubAccount, Repository, RepositoryAccess } from '../types/github';
import { GitHubError, githubRequest, repositoryData } from '../integrations/github/client';

const repositoryPage = z.array(repositoryData);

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

export async function repositoryList(token: string | undefined, page: number) {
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

export async function repositoryAccess(headers: Headers, requestedId: string | undefined): Promise<RepositoryAccess> {
  const selected = await selectAccount(headers, requestedId);
  if (selected.status !== 'selected') return selected;
  const { active, accounts, token } = selected;
  const [choices, listing] = await Promise.all([
    Promise.all(accounts.map(account => githubAccount(account.accountId, token))),
    repositoryList(token, 1),
  ]);
  return { ...listing, selection: { activeId: active.accountId, accounts: choices } };
}

const installationPage = z.object({
  installations: z.array(z.object({
    id: z.int().positive(), account: profile.nullable(), app_slug: z.string(),
    suspended_at: z.string().nullable(), permissions: z.object({ contents: z.string().optional() }),
  })),
});

export async function findInstallation(token: string, slug: string, owner: string | undefined) {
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

export async function verifyInstallation(token: string, installationId: number, repositoryId: number) {
  for (let page = 1; ; page++) {
    const result = await githubRequest(`/user/installations/${installationId}/repositories?per_page=100&page=${page}`, token);
    const { repositories } = z.object({ repositories: repositoryPage }).parse(await result.json());
    if (repositories.some(item => item.id === repositoryId)) return installationId;
    if (!result.headers.get('link')?.includes('rel="next"')) return null;
  }
}

export async function resolveRepository(headers: Headers, accountId: string, repositoryId: number) {
  const selected = await selectAccount(headers, accountId);
  if (selected.status !== 'selected') throw new ServiceError(403, 'Choose a connected GitHub account.');
  const { token } = selected;
  if (!token) throw new ServiceError(403, 'Reconnect your GitHub account.');

  try {
    const repo = await findRepository(token, repositoryId);
    if (!repo) throw new ServiceError(404, 'This repository is no longer available.');
    const owner = repo.fullName.split('/')[0]!.toLowerCase();
    const installationId = await findInstallation(token, selected.slug, owner);
    const githubInstallationId = installationId && await verifyInstallation(token, installationId, repo.id);
    if (repo.private && !githubInstallationId) {
      throw new ServiceError(403, 'Grant Marcel access to this private repository on GitHub.');
    }
    return { repo, githubInstallationId, token };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    if (error instanceof GitHubError && error.limited) throw new ServiceError(429, 'GitHub rate limit reached. Try again later.');
    if (error instanceof GitHubError && error.status === 401) throw new ServiceError(403, 'Reconnect your GitHub account.');
    throw new ServiceError(502, 'Could not verify repository access with GitHub. Try again.');
  }
}

import { createAppAuth } from '@octokit/auth-app';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';

export const sha = z.string().regex(/^[a-f0-9]{40}$/);

export class GitHubError extends Error {
  constructor(readonly status: number, readonly limited: boolean) {
    super('GitHub request failed');
  }
}

export const repositoryData = z.object({
  id: z.int().positive(), full_name: z.string(), default_branch: z.string(), private: z.boolean(),
});

export async function githubRequest(path: string, accessToken?: string, signal?: AbortSignal) {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: { ...(accessToken && { Authorization: `Bearer ${accessToken}` }), Accept: 'application/vnd.github+json', 'User-Agent': 'Marcel' },
    redirect: 'error',
    signal: timeout(10000, signal),
  });
  if (!response.ok) {
    const limited = response.status === 429 || response.headers.has('retry-after') || response.headers.get('x-ratelimit-remaining') === '0';
    throw new GitHubError(response.status, limited);
  }
  return response;
}

function timeout(ms: number, signal: AbortSignal | undefined) {
  const deadline = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}

export async function installationToken(repositoryId: number, installationId: number) {
  const appId = process.env.GITHUB_CLIENT_ID;
  const path = process.env.GITHUB_APP_PRIVATE_KEY_PATH;
  if (!appId || !path) throw new Error('GitHub App signing is not configured.');
  const authenticate = createAppAuth({ appId, privateKey: await readFile(path, 'utf8') });
  const { token } = await authenticate({
    type: 'installation', installationId, repositoryIds: [repositoryId], permissions: { contents: 'read' },
  });
  return token;
}

export async function downloadArchive(fullName: string, commit: string, token: string | undefined, signal?: AbortSignal) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) throw new Error('Invalid repository');
  const id = sha.parse(commit);
  const response = await fetch(`https://api.github.com/repos/${fullName}/tarball/${id}`, {
    headers: { ...(token && { Authorization: `Bearer ${token}` }), 'User-Agent': 'Marcel' },
    redirect: 'manual', signal: timeout(15000, signal),
  });
  if (response.status !== 302) throw new GitHubError(response.status, response.status === 429);
  const location = new URL(response.headers.get('location') ?? '');
  if (location.origin !== 'https://codeload.github.com' || location.username || location.password) {
    throw new Error('Unexpected archive location');
  }
  const archive = await fetch(location, { redirect: 'error', signal: timeout(120000, signal) });
  if (!archive.ok || !archive.body) throw new GitHubError(archive.status, false);
  return archive.body;
}

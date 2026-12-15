import { createAppAuth } from '@octokit/auth-app';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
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

async function githubRead(url: string | URL, options: RequestInit, ms: number, signal: AbortSignal | undefined) {
  const read = () => fetch(url, { ...options, signal: timeout(ms, signal) });
  try {
    const response = await read();
    if (![500, 502, 503, 504].includes(response.status) || response.headers.has('retry-after') ||
        response.headers.get('x-ratelimit-remaining') === '0') return response;
    await response.body?.cancel();
  } catch (error) {
    if (signal?.aborted || !(error instanceof Error)) throw error;
    const code = 'code' in error ? String(error.code) : '';
    if (error.name !== 'TimeoutError' && !['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN'].includes(code)) throw error;
  }
  await sleep(350, undefined, { signal });
  return read();
}

export async function githubRequest(path: string, accessToken?: string, signal?: AbortSignal) {
  const response = await githubRead(`https://api.github.com${path}`, {
    headers: { ...(accessToken && { Authorization: `Bearer ${accessToken}` }), Accept: 'application/vnd.github+json', 'User-Agent': 'Marcel' },
    redirect: 'error',
  }, 10000, signal);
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

export function hasGitHubAppKey() {
  return Boolean(process.env.GITHUB_APP_PRIVATE_KEY?.trim() || process.env.GITHUB_APP_PRIVATE_KEY_PATH);
}

export async function installationToken(repositoryId: number, installationId: number) {
  const appId = process.env.GITHUB_CLIENT_ID;
  const path = process.env.GITHUB_APP_PRIVATE_KEY_PATH;
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim().replace(/\\n/g, '\n') || (path && await readFile(path, 'utf8'));
  if (!appId || !privateKey) throw new Error('GitHub App signing is not configured.');
  const authenticate = createAppAuth({ appId, privateKey });
  const { token } = await authenticate({
    type: 'installation', installationId, repositoryIds: [repositoryId], permissions: { contents: 'read' },
  });
  return token;
}

export async function downloadArchive(fullName: string, commit: string, token: string | undefined, signal?: AbortSignal) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) throw new Error('Invalid repository');
  const id = sha.parse(commit);
  const response = await githubRead(`https://api.github.com/repos/${fullName}/tarball/${id}`, {
    headers: { ...(token && { Authorization: `Bearer ${token}` }), 'User-Agent': 'Marcel' },
    redirect: 'manual',
  }, 10000, signal);
  if (response.status !== 302) throw new GitHubError(response.status, response.status === 429);
  const location = new URL(response.headers.get('location') ?? '');
  if (location.origin !== 'https://codeload.github.com' || location.username || location.password) {
    throw new Error('Unexpected archive location');
  }
  const archive = await githubRead(location, { redirect: 'error' }, 120000, signal);
  if (!archive.ok || !archive.body) throw new GitHubError(archive.status, false);
  return archive.body;
}

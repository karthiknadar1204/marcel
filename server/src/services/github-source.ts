import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { githubApp } from '../config/auth';
import { selectAccount } from '../github';
import { downloadArchive, GitHubError, githubRequest, installationToken, repositoryData, sha } from '../integrations/github/client';

export { sha };
export const branchName = z.string().min(1).max(255).refine(name =>
  !name.startsWith('/') && !name.endsWith('/') && !name.includes('..') && !name.includes('//') &&
  !name.startsWith('.') && !name.includes('/.') && !/[\s\x00-\x1f~^:?*\[\\]/.test(name)
);
export const revision = z.strictObject({ branch: branchName, sha });
export type Revision = z.infer<typeof revision>;

const branchData = z.object({ name: z.string(), commit: z.object({ sha }) });
const commitData = z.object({
  sha,
  commit: z.object({
    message: z.string(), tree: z.object({ sha }),
    author: z.object({ name: z.string(), date: z.string() }).nullish(),
  }),
});

function summary(item: z.infer<typeof commitData>) {
  return {
    sha: item.sha, message: item.commit.message.split('\n')[0]!.slice(0, 240),
    author: item.commit.author?.name ?? null, date: item.commit.author?.date ?? null,
  };
}

export function sourceError(error: unknown) {
  if (error instanceof HTTPException) return error;
  if (error instanceof GitHubError) {
    if (error.limited) return new HTTPException(429, { message: 'GitHub rate limit reached. Try again later.' });
    if (error.status === 401) return new HTTPException(403, { message: 'Reconnect your GitHub account.' });
    if (error.status === 409) return new HTTPException(409, { message: 'This repository has no commits yet.' });
    if ([403, 404].includes(error.status)) return new HTTPException(403, {
      message: 'Source unavailable. Check the branch and Marcel’s read access on GitHub.',
    });
  }
  return new HTTPException(502, { message: 'Could not load source from GitHub. Try again.' });
}

export async function linkedSource(headers: Headers, accountId: string, id: number) {
  const selected = await selectAccount(headers, accountId);
  if (selected.status !== 'selected' || !selected.token) throw new HTTPException(403, { message: 'Reconnect this GitHub account.' });
  const response = await githubRequest(`/repositories/${id}`, selected.token);
  const repo = repositoryData.parse(await response.json());
  if (repo.id !== id) throw new HTTPException(404, { message: 'Repository not found.' });
  return new GitHubSource(repo.full_name, selected.token);
}

export class GitHubSource {
  constructor(private readonly fullName: string, private readonly token: string) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) throw new Error('Invalid repository');
  }

  async request(path: string) {
    return githubRequest(`/repos/${this.fullName}${path}`, this.token);
  }

  async branches(page: number) {
    const response = await this.request(`/branches?per_page=100&page=${page}`);
    const rows = z.array(branchData).parse(await response.json());
    return { items: rows.map(row => row.name), more: response.headers.get('link')?.includes('rel="next"') ?? false };
  }

  private async head(branch: string) {
    const response = await this.request(`/branches/${encodeURIComponent(branch)}`);
    const data = branchData.parse(await response.json());
    if (data.name !== branch) throw new HTTPException(409, { message: 'Choose an existing branch.' });
    return data.commit.sha;
  }

  async commits(branch: string, page: number) {
    const head = await this.head(branch);
    const response = await this.request(`/commits?sha=${head}&per_page=30&page=${page}`);
    const items = z.array(commitData).parse(await response.json()).map(summary);
    return { items, more: response.headers.get('link')?.includes('rel="next"') ?? false };
  }

  async commit(branch: string, selected: string | undefined) {
    const head = await this.head(branch);
    const id = selected ?? head;
    if (id !== head) {
      const compare = await this.request(`/compare/${id}...${head}?per_page=1`);
      const { status } = z.object({ status: z.string() }).parse(await compare.json());
      if (status !== 'ahead') throw new HTTPException(409, { message: 'Choose a commit that belongs to this branch.' });
    }
    const response = await this.request(`/commits/${id}?per_page=1`);
    const item = commitData.parse(await response.json());
    if (item.sha !== id) throw new HTTPException(409, { message: 'GitHub returned a different commit.' });
    return { ...summary(item), tree: item.commit.tree.sha };
  }

  archive(commit: string) {
    return downloadArchive(this.fullName, commit, this.token);
  }
}

export async function installationSource(fullName: string, repositoryId: number, installationId: number) {
  if (!githubApp || !process.env.GITHUB_APP_PRIVATE_KEY_PATH) {
    throw new HTTPException(503, { message: 'GitHub App signing is not configured.' });
  }
  return new GitHubSource(fullName, await installationToken(repositoryId, installationId));
}

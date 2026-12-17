import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { auth, githubApp } from '../config/auth';
import { db } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { githubRequest, repositoryData } from '../integrations/github/client';
import { account, projects } from '../models';
import { insertProject } from '../repositories/project';
import { directory, projectSettings } from '../validators/project';
import { revision } from '../validators/source';
import { inspectSource } from './framework';
import { findInstallation, verifyInstallation } from './github';
import { GitHubSource, sourceError } from './github-source';

const repository = z.string().max(200).regex(/^[a-z\d][a-z\d-]*\/[\w.-]+$/i)
  .refine(value => !['.', '..'].includes(value.split('/')[1]!));
export const linkRequest = z.strictObject({
  name: projectSettings.shape.name, root: directory, repository, revision,
  githubAccountId: z.string().regex(/^\d{1,24}$/).optional(),
});

export async function readRevision(userId: string, input: Omit<z.infer<typeof linkRequest>, 'name'>) {
  if (!githubApp) throw new ServiceError(503, 'GitHub is not configured.');
  const [selected] = await db.select({ id: account.id, githubAccountId: account.accountId }).from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'github'),
      input.githubAccountId ? eq(account.accountId, input.githubAccountId) : undefined))
    .orderBy(desc(account.updatedAt)).limit(1);
  if (!selected) throw new ServiceError(403, 'Connect GitHub from your Marcel workspace before linking.');
  const credentials = await auth.api.getAccessToken({ body: { userId, accountId: selected.id } }).catch(() => null);
  const token = credentials?.accessToken;
  if (!token) throw new ServiceError(403, 'Reconnect GitHub in your Marcel workspace.');
  try {
    const res = await githubRequest('/repos/' + input.repository, token);
    const repo = repositoryData.parse(await res.json());
    if (repo.full_name.toLowerCase() !== input.repository.toLowerCase()) throw new ServiceError(409, 'Repository changed.');
    const owner = repo.full_name.split('/')[0]!.toLowerCase();
    const installation = await findInstallation(token, githubApp.slug, owner);
    const installationId = installation && await verifyInstallation(token, installation, repo.id);
    if (repo.private && !installationId) throw new ServiceError(403, 'Grant Marcel read access to the repository in GitHub.');
    const source = await inspectSource(new GitHubSource(repo.full_name, token), input.root, input.revision);
    return { repositoryId: repo.id, repository: repo.full_name, private: repo.private, branch: repo.default_branch,
      githubAccountId: selected.githubAccountId, manualInstallationId: installationId, source };
  } catch (error) {
    throw sourceError(error);
  }
}

export const cliProjectFields = {
  id: projects.id, name: projects.name, repository: projects.repository, root: projects.root, productionBranch: projects.branch,
  framework: sql<string | null>`${projects.source}->>'framework'`,
  packageManager: sql<string | null>`${projects.source}->>'packageManager'`,
  automaticBuilds: sql<boolean>`${projects.githubInstallationId} is not null`,
};

export async function cliProject(userId: string, id: string) {
  const [project] = await db.select(cliProjectFields).from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.id, id)));
  if (!project) throw new ServiceError(404, 'Project not found in this workspace.');
  return project;
}

export async function linkProject(userId: string, input: z.infer<typeof linkRequest>) {
  const { name, root } = input;
  const source = await readRevision(userId, input);
  const result = await db.transaction(tx => insertProject(tx, { userId, name, root, ...source }, []));
  if (!result) throw new ServiceError(409, 'Project name already in use. Choose a different --name.');
  const id = result.created ? result.project.id : result.id;
  return { project: await cliProject(userId, id), created: result.created };
}

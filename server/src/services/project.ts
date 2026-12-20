import { symmetricEncrypt } from 'better-auth/crypto';
import { rm } from 'node:fs/promises';
import { removeRelease } from '../integrations/aws/storage';
import { deleteRuntime } from '../integrations/aws/runtime';
import { projectDomains } from '../repositories/domain';
import { domainDetails, usesManagedDns } from './domain-dns';
import { defaultConnectionGroup, deleteTemplate } from '../integrations/aws/domain-routing';
import { deleteDistribution } from '../integrations/aws/cdn';
import {
  findProject, findProjectName, insertProject, listOwnedProjects, listVariables, removeProject, saveProject,
} from '../repositories/project';
import { db } from '../config/db';
import { enqueueProjectBuild } from './deployment';
import { previewUrl } from '../config/preview';
import type { HistoryQuery, ProjectImport, ProjectQuery, ProjectSettings } from '../validators/project';
import type { Revision } from '../validators/source';
import { recentDeployments, workspaceDeployments } from '../repositories/deployment';
import { ServiceError } from '../errors/service-error';
import { inspectSource } from './framework';
import { resolveRepository } from './github';
import { GitHubSource, installationSource, sourceError } from './github-source';
import { branchDomains, latestReady, productionState, releaseHistory, rollbackTarget } from '../repositories/production';
import { projectSourceDirectory } from './source-files';

export async function listProjects(userId: string, query: ProjectQuery) {
  const size = 24;
  const [items, deployments] = await Promise.all([
    listOwnedProjects(userId, query, size + 1, (query.page - 1) * size),
    query.view === 'overview' ? workspaceDeployments(userId) : undefined,
  ]);
  const projects = items.slice(0, size).map(({ host, custom, ...item }) => ({
    ...item, productionUrl: custom ? 'https://' + custom : item.currentId && host ? previewUrl(host) : null,
  }));
  return { projects, hasMore: items.length > size, deployments };
}

async function ownedProject(userId: string, id: string) {
  const project = await findProject(userId, id);
  if (!project) throw new ServiceError(404, 'Project not found.');
  return project;
}

async function overviewRelease(project: { id: string; name: string }) {
  const production = await productionState(project);
  if (!production.current) return { production, fallback: await latestReady(project.id), rollback: null };
  return { production, fallback: null, rollback: await rollbackTarget(project.id, production.current.id) };
}

export async function getProject(userId: string, id: string) {
  const project = await ownedProject(userId, id);
  const [variables, deployments, release] = await Promise.all([
    listVariables(id),
    recentDeployments(id, 5, 0, {}),
    overviewRelease(project),
  ]);
  return { ...project, variables, deployments, ...release, automaticBuilds: !!process.env.MARCEL_HOSTING_STACK && project.connected };
}

export async function getDomains(userId: string, id: string) {
  const project = await findProjectName(userId, id);
  if (!project) throw new ServiceError(404, 'Project not found.');
  const [production, branches, rows] = await Promise.all([productionState(project), branchDomains(id), projectDomains(id)]);
  const productionReady = !!production.current && new URL(production.generatedUrl).hostname.endsWith('.cloudfront.net');
  const needsTarget = rows.some(row => row.verifiedAt && !row.removing && !row.target && usesManagedDns(row));
  const group = productionReady && needsTarget ? await defaultConnectionGroup().catch(error => {
    console.warn('Could not load the default CloudFront connection group', error.name);
    return undefined;
  }) : undefined;
  return { production, productionReady, branches, custom: rows.map(row => domainDetails(row, group?.target)) };
}

export async function getHistory(userId: string, id: string, query: HistoryQuery, limit: number) {
  const { view, page } = query;
  const project = await findProjectName(userId, id);
  if (!project) throw new ServiceError(404, 'Project not found.');
  const offset = (page - 1) * limit;
  const [production, rows] = await Promise.all([
    productionState(project),
    view === 'releases' ? releaseHistory(project.id, offset, limit + 1) : recentDeployments(project.id, limit + 1, offset, query),
  ]);
  return { project, production, view, items: rows.slice(0, limit), hasMore: rows.length > limit };
}

async function projectSource(headers: Headers, accountId: string, repoId: number, root: string, revision: Revision) {
  const access = await resolveRepository(headers, accountId, repoId);
  const { repo, githubInstallationId, token } = access;
  const source = await inspectSource(new GitHubSource(repo.fullName, token), root, revision).catch(error => {
    throw sourceError(error);
  });
  return { source, githubInstallationId, repository: repo.fullName, branch: repo.defaultBranch, private: repo.private };
}

export async function projectArchive(userId: string, id: string, headers: Headers) {
  const project = await ownedProject(userId, id);
  if (!project.source) throw new ServiceError(409, 'Select a commit from Edit setup first.');
  const access = await resolveRepository(headers, project.githubAccountId, project.repositoryId);
  try {
    const { repo, githubInstallationId, token } = access;
    const source = githubInstallationId && (process.env.GITHUB_APP_PRIVATE_KEY || process.env.GITHUB_APP_PRIVATE_KEY_PATH)
      ? await installationSource(repo.fullName, repo.id, githubInstallationId)
      : new GitHubSource(repo.fullName, token);
    const archive = await source.archive(project.source.sha);
    return { archive, sha: project.source.sha };
  } catch (error) {
    throw sourceError(error);
  }
}

export async function encryptVariables(rows: ProjectSettings['variables']) {
  const key = process.env.PROJECT_ENCRYPTION_KEY;
  if (rows.length && (!key || key.length < 32)) throw new Error('Project encryption key missing');
  return Promise.all(rows.map(async row => ({
    key: row.key, target: row.target,
    encryptedValue: row.value === undefined ? undefined : await symmetricEncrypt({ key: key!, data: row.value }),
  })));
}

export async function importProject(userId: string, headers: Headers, input: ProjectImport) {
  const { root, githubAccountId, repositoryId, revision } = input;
  const source = await projectSource(headers, githubAccountId, repositoryId, root, revision);
  return createImportedProject(userId, input, source);
}

export async function createImportedProject(userId: string, input: ProjectImport, source: Awaited<ReturnType<typeof projectSource>>) {
  const { name, root, githubAccountId, repositoryId, variables } = input;
  const values = await encryptVariables(variables);
  return db.transaction(async tx => {
    const result = await insertProject(tx,
      { userId, name, root, githubAccountId, repositoryId, ...source },
      values.map(row => ({ ...row, encryptedValue: row.encryptedValue! })),
    );
    if (!result?.created) return result;
    const deployment = await enqueueProjectBuild(tx, result.project, {
      requestId: crypto.randomUUID(), environment: 'production',
    });
    return { id: result.project.id, created: true as const, deploymentId: deployment.id };
  });
}

export async function editProject(userId: string, id: string, headers: Headers, input: ProjectSettings) {
  const { name, root, variables, revision } = input;
  const current = await ownedProject(userId, id);
  const source = await projectSource(headers, current.githubAccountId, current.repositoryId, root, revision);
  return saveProject(userId, id, { name, root, ...source }, await encryptVariables(variables));
}

export async function deleteProject(userId: string, id: string) {
  const releases = await removeProject(userId, id);
  if (!releases) throw new ServiceError(404, 'Project not found.');
  if (releases.length && process.env.MARCEL_HOSTING_STACK) {
    await deleteRuntime(id);
    void deleteTemplate(id).catch(() => console.error('Custom domain cleanup failed', id));
    void deleteDistribution(id).catch(() => console.error('CDN cleanup failed', id));
  }
  for (const release of releases) {
    await removeRelease(release.id).catch(() => console.error('Release cleanup failed', release.id));
  }
  await rm(projectSourceDirectory(id), { recursive: true, force: true }).catch(() => {
    console.error('Could not remove project source files', id);
  });
}

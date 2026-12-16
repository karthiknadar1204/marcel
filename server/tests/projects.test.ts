import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { symmetricDecrypt } from 'better-auth/crypto';
import { testUtils } from 'better-auth/plugins';
import { and, eq, sql } from 'drizzle-orm';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { account, buildJobs, deploymentEvents, projects, projectVariables, session } from '../src/models';
import { installationSource } from '../src/services/github-source';

const endpoint = '/api/projects';

test('project endpoints require a session', async () => {
  for (const route of ['installation', 'repositories', 'repositories/2']) {
    const response = await app.request('/api/github/' + route);
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toContain('no-store');
  }
  for (const route of ['branches', 'commits', 'detect']) {
    expect((await app.request('/api/github/source/' + route)).status).toBe(401);
  }
  const deployments = `${endpoint}/${crypto.randomUUID()}/deployments`;
  expect((await app.request(deployments, { method: 'POST' })).status).toBe(401);
  expect((await app.request(`${deployments}/${crypto.randomUUID()}`)).status).toBe(401);
  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const path = method === 'GET' || method === 'POST' ? endpoint : `${endpoint}/${crypto.randomUUID()}`;
    const response = await app.request(path, { method });
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toContain('no-store');
  }
});

const branch = process.env.TEST_BRANCH;
const repo = process.env.TEST_REPOSITORY;

test.skipIf(!branch || !repo)('a GitHub import is persistent, idempotent and private to its owner', async () => {
  const [current] = await db.select({ id: sql<string>`current_setting('neon.branch_id')` }).from(account).limit(1);
  expect(current?.id).toBe(branch!);
  const accounts = await db.select({ userId: account.userId, githubAccountId: account.accountId })
    .from(account).where(eq(account.providerId, 'github'));
  expect(accounts).toHaveLength(1);
  const [owner] = accounts;
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  const login = await helpers.login({ userId: owner.userId });
  const other = await helpers.saveUser(helpers.createUser({ workspaceSlug: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test` }));
  const guest = await helpers.login({ userId: other.id });
  const name = `test-${crypto.randomUUID()}`;
  const value = crypto.randomUUID();
  const headers = new Headers(login.headers);
  headers.set('content-type', 'application/json');
  guest.headers.set('content-type', 'application/json');
  const store = await mkdtemp(join(tmpdir(), 'marcel-checkout-'));
  const previousStore = process.env.MARCEL_SOURCE_DIR;
  process.env.MARCEL_SOURCE_DIR = store;
  try {
    const setup = '/api/github/installation';
    const accountSetup = setup + '?account=' + owner.githubAccountId;
    expect((await app.request(accountSetup, { headers: guest.headers })).status).toBe(404);
    expect((await app.request(setup + '?account=0', { headers })).status).toBe(404);
    const installation = await app.request(setup, { headers });
    expect(installation.status).toBe(200);
    expect(installation.headers.get('cache-control')).toContain('no-store');
    const accessSetup = await installation.json();
    expect(accessSetup.accountId).toBe(owner.githubAccountId);
    expect(accessSetup.slug).toBe(process.env.GITHUB_APP_SLUG);
    expect(typeof accessSetup.installed).toBe('boolean');
    if (process.env.TEST_INSTALLATION_ID) expect(accessSetup.installed).toBe(true);
    const repositories = await app.request('/api/github/repositories', { headers });
    const access = await repositories.json();
    expect(access.status).toBe('ready');
    expect(access.repositories.length).toBeLessThanOrEqual(100);
    expect(typeof access.more).toBe('boolean');
    const nextPage = (page: number) => `/api/github/repositories/${page}?account=${owner.githubAccountId}`;
    expect((await app.request(nextPage(0), { headers })).status).toBe(400);
    expect((await app.request(nextPage(2), { headers: guest.headers })).status).toBe(403);
    const available = [...access.repositories];
    let more = access.more;
    for (let page = 2; more; page++) {
      const response = await app.request(nextPage(page), { headers });
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toContain('no-store');
      const batch = await response.json();
      expect(batch.repositories.length).toBeLessThanOrEqual(100);
      expect(typeof batch.more).toBe('boolean');
      available.push(...batch.repositories);
      more = batch.more;
    }
    const selected = available.find(item => item.fullName === repo);
    expect(selected).toBeDefined();
    const existing = await db.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.userId, owner.userId), eq(projects.repositoryId, selected.id)));
    expect(existing).toHaveLength(0);
    const query = new URLSearchParams({ account: owner.githubAccountId, repository: selected.id, branch: selected.defaultBranch });
    const source = (route: string) => `/api/github/source/${route}?${query}`;
    const branches = await (await app.request(source('branches'), { headers })).json();
    expect(branches.items).toContain(selected.defaultBranch);
    expect((await app.request(source('branches'), { headers: guest.headers })).status).toBe(403);
    const commits = await (await app.request(source('commits'), { headers })).json();
    const revision = { branch: selected.defaultBranch, sha: commits.items[1].sha };
    expect(revision.sha).toMatch(/^[a-f0-9]{40}$/);
    query.set('sha', revision.sha);
    query.set('root', 'missing-' + name);
    expect((await app.request(source('detect'), { headers })).status).toBe(422);
    query.set('root', 'client');
    const preview = await (await app.request(source('detect'), { headers })).json();
    expect(preview.framework).toBe('Next.js');
    expect(preview.packageManager).toBe('bun');
    expect(preview.buildCommand).toBe('bun run build');
    expect(preview.outputDirectory).toBe('.next');
    expect(preview.sha).toBe(revision.sha);
    const input = {
      name, githubAccountId: owner.githubAccountId, repositoryId: selected.id, root: `./client/`, revision,
      variables: [{ key: 'TOKEN', target: 'preview', value }, { key: 'TOKEN', target: 'production', value: 'different' }],
    };
    const post = (data: typeof input) => app.request(endpoint, { headers, method: 'POST', body: JSON.stringify(data) });
    expect((await post({ ...input, root: '../escape' })).status).toBe(400);
    expect((await post({ ...input, githubAccountId: '0' })).status).toBe(403);
    expect((await post({ ...input, variables: [input.variables[0], input.variables[0]] })).status).toBe(400);
    const responses = await Promise.all([post(input), post({ ...input, root: 'client' })]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 201]);
    const results = await Promise.all(responses.map(r => r.json()));
    const { id, deploymentId } = results.find(result => result.created);
    const repeated = results.find(result => !result.created);
    expect(repeated.deploymentId).toBeUndefined();
    expect(id).toBe(repeated.id);
    const url = `${endpoint}/${id}`;
    const detail = await app.request(url, { headers });
    expect(detail.status).toBe(200);
    const project = await detail.json();
    expect(project.repository).toBe(repo);
    expect(project.root).toBe('client');
    expect(project.source).toEqual(preview);
    expect(project.deployments).toMatchObject([{
      id: deploymentId, environment: 'production', status: 'queued', commitSha: revision.sha,
    }]);
    expect(project.production.pendingId).toBe(deploymentId);
    if (process.env.TEST_INSTALLATION_ID) {
      const [saved] = await db.select({ installationId: projects.githubInstallationId })
        .from(projects).where(eq(projects.id, id));
      expect(saved.installationId).toBe(Number(process.env.TEST_INSTALLATION_ID));
      const installed = await installationSource(project.repository, selected.id, saved.installationId!);
      const commit = await installed.commit(revision.branch, revision.sha);
      expect(commit.sha).toBe(revision.sha);
    }
    expect((await app.request(url + '/archive', { headers: guest.headers })).status).toBe(404);
    const archive = await app.request(url + '/archive', { headers });
    expect(archive.status).toBe(200);
    expect(archive.headers.get('content-disposition')).toContain(revision.sha);
    expect(archive.headers.get('location')).toBeNull();
    const header = Buffer.alloc(1024);
    let offset = 0;
    for await (const chunk of archive.body!.pipeThrough(new DecompressionStream('gzip'))) {
      if (offset >= header.length) continue;
      const part = chunk.subarray(0, header.length - offset);
      header.set(part, offset);
      offset += part.length;
    }
    expect(header.toString()).toContain(`comment=${revision.sha}\n`);
    expect(project.branch).toBe(selected.defaultBranch);
    expect(project.variables).toHaveLength(2);
    expect(JSON.stringify(project)).not.toContain(value);
    const list = await (await app.request(endpoint, { headers })).json();
    expect(list.projects.filter((p: { id: string }) => p.id === id)).toHaveLength(1);
    const update = { name, root: 'client', revision, variables: project.variables };
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const body = method === 'PUT' ? JSON.stringify(update) : undefined;
      expect((await app.request(url, { method, headers: guest.headers, body })).status).toBe(404);
    }
    expect((await app.request(endpoint + '/invalid', { headers })).status).toBe(404);
    const deploy = (requestId: string, credentials: Headers) => app.request(url + '/deployments', {
      method: 'POST', headers: credentials, body: JSON.stringify({
        requestId, environment: 'preview', commitSha: revision.sha, projectUpdatedAt: project.updatedAt,
      }),
    });
    const requestId = crypto.randomUUID();
    expect((await deploy(requestId, guest.headers)).status).toBe(404);
    const queued = await deploy(requestId, headers);
    expect(queued.status).toBe(201);
    const deployment = await queued.json();
    const permalink = url + '/deployments/' + deployment.id;
    expect((await app.request(permalink, { headers: guest.headers })).status).toBe(404);
    expect((await app.request(url + '/domains', { headers: guest.headers })).status).toBe(404);
    expect((await app.request(url + '/domains', { headers })).status).toBe(200);
    const guestOverview = await (await app.request(endpoint, { headers: guest.headers })).json();
    expect(guestOverview.deployments).toEqual([]);
    const edit = (data: typeof update) => app.request(url, { method: 'PUT', headers, body: JSON.stringify(data) });
    expect((await edit({ ...update, variables: [{ key: 'MISSING', target: 'both' }] })).status).toBe(409);
    expect((await edit({ ...update, root: 'server' })).status).toBe(200);
    const changed = await (await app.request(url, { headers })).json();
    expect(changed.source.framework).toBe('Hono');
    expect(changed.source.buildCommand).toBeNull();
    expect(changed.deployments).toEqual([deployment, ...project.deployments]);
    expect((await deploy(crypto.randomUUID(), headers)).status).toBe(409);
    expect((await (await deploy(requestId, headers)).json()).id).toBe(deployment.id);
    const snapshot = await (await app.request(permalink, { headers })).json();
    expect(snapshot).toMatchObject({
      ...deployment, commitSha: revision.sha, root: 'client', framework: 'Next.js', status: 'queued',
    });
    expect(JSON.stringify(snapshot)).not.toContain(value);
    expect(snapshot.sourcePrepared).toBe(false);
    const firstBuild = url + '/deployments/' + deploymentId;
    expect((await app.request(firstBuild + '/cancel', { method: 'POST', headers, body: '{}' })).status).toBe(200);
    const worker = Bun.spawn([process.execPath, 'run', 'worker', '--once'], {
      cwd: import.meta.dir + '/..', env: { ...process.env, MARCEL_BUILD_STACK: '' },
      stdout: 'pipe', stderr: 'pipe',
    });
    expect(await worker.exited).toBe(0);
    const prepared = await (await app.request(permalink, { headers })).json();
    expect(prepared).toMatchObject({
      status: 'preparing', sourcePrepared: true, commitSha: revision.sha, root: 'client', failureReason: null,
    });
    expect(JSON.stringify(prepared)).not.toContain(store);
    const [job] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, deployment.id));
    expect(job).toMatchObject({ status: 'prepared', attempts: 1, leaseToken: null, leaseExpiresAt: null });
    expect(job.variables).toHaveLength(1);
    expect(job.variables[0].key).toBe('TOKEN');
    expect(job.variables[0].encryptedValue).not.toContain(value);
    expect(await symmetricDecrypt({ key: process.env.PROJECT_ENCRYPTION_KEY!, data: job.variables[0].encryptedValue })).toBe(value);
    const directory = join(store, id, deployment.id, String(job.attempts));
    expect((await Bun.file(join(directory, 'client/package.json')).json()).name).toBe('client');
    expect(await Bun.file(join(directory, 'client/bun.lock')).exists()).toBe(true);
    expect(await Bun.file(join(directory, 'server/package.json')).exists()).toBe(true);
    expect(await Bun.file(join(directory, 'server/.env.local')).exists()).toBe(false);
    const events = await db.select().from(deploymentEvents)
      .where(eq(deploymentEvents.deploymentId, deployment.id)).orderBy(deploymentEvents.sequence);
    expect(events.map(event => event.status)).toEqual(['queued', 'preparing', 'preparing']);
    expect(events.at(-1)?.message).toMatch(/^Prepared \d+ source files\.$/);
    const stored = await db.select().from(projectVariables).where(eq(projectVariables.projectId, id));
    const savedVariable = stored.find(row => row.target === 'preview')!;
    expect(savedVariable.encryptedValue).not.toContain(value);
    expect(await symmetricDecrypt({ key: process.env.PROJECT_ENCRYPTION_KEY!, data: savedVariable.encryptedValue })).toBe(value);
    expect((await app.request(url, { method: 'DELETE', headers: guest.headers })).status).toBe(404);
    expect(await Bun.file(join(directory, 'client/package.json')).exists()).toBe(true);
    expect((await app.request(url, { method: 'DELETE', headers })).status).toBe(204);
    expect(await Bun.file(join(directory, 'client/package.json')).exists()).toBe(false);
    expect((await app.request(permalink, { headers })).status).toBe(404);
    expect((await app.request(url, { headers })).status).toBe(404);
    expect(await db.select().from(projectVariables).where(eq(projectVariables.projectId, id))).toHaveLength(0);
  } finally {
    if (previousStore === undefined) delete process.env.MARCEL_SOURCE_DIR;
    else process.env.MARCEL_SOURCE_DIR = previousStore;
    await rm(store, { recursive: true, force: true });
    await db.delete(projects).where(and(eq(projects.userId, owner.userId), eq(projects.name, name)));
    await helpers.deleteUser(other.id);
    await db.delete(session).where(eq(session.id, login.session.id));
  }
}, 300000);

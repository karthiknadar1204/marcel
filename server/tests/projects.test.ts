import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { symmetricDecrypt } from 'better-auth/crypto';
import { testUtils } from 'better-auth/plugins';
import { and, eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/auth';
import { db } from '../src/config/db';
import { account, projects, projectVariables, session } from '../src/config/schema';

const endpoint = '/api/projects';

test('project endpoints require a session', async () => {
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
  const other = await helpers.saveUser(helpers.createUser({ email: `${crypto.randomUUID()}@example.test` }));
  const guest = await helpers.login({ userId: other.id });
  const name = `test-${crypto.randomUUID()}`;
  const value = crypto.randomUUID();
  const headers = new Headers(login.headers);
  headers.set('content-type', 'application/json');
  guest.headers.set('content-type', 'application/json');
  try {
    const repositories = await app.request('/api/github/repositories', { headers });
    const access = await repositories.json();
    expect(access.status).toBe('ready');
    const selected = access.repositories.find((item: { fullName: string }) => item.fullName === repo);
    expect(selected).toBeDefined();
    const input = {
      name, githubAccountId: owner.githubAccountId, repositoryId: selected.id, root: `./${name}/`,
      variables: [{ key: 'TOKEN', target: 'preview', value }, { key: 'TOKEN', target: 'production', value: 'different' }],
    };
    const post = (data: typeof input) => app.request(endpoint, { headers, method: 'POST', body: JSON.stringify(data) });
    expect((await post({ ...input, root: '../escape' })).status).toBe(400);
    expect((await post({ ...input, githubAccountId: '0' })).status).toBe(403);
    expect((await post({ ...input, variables: [input.variables[0], input.variables[0]] })).status).toBe(400);
    const responses = await Promise.all([post(input), post({ ...input, root: name })]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 201]);
    const [{ id }, repeated] = await Promise.all(responses.map(r => r.json()));
    expect(id).toBe(repeated.id);
    const url = `${endpoint}/${id}`;
    const detail = await app.request(url, { headers });
    expect(detail.status).toBe(200);
    const project = await detail.json();
    expect(project.repository).toBe(repo);
    expect(project.root).toBe(name);
    expect(project.branch).toBe(selected.defaultBranch);
    expect(project.variables).toHaveLength(2);
    expect(JSON.stringify(project)).not.toContain(value);
    const list = await (await app.request(endpoint, { headers })).json();
    expect(list.projects.filter((p: { id: string }) => p.id === id)).toHaveLength(1);
    const update = { name, root: name, variables: project.variables };
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const body = method === 'PUT' ? JSON.stringify(update) : undefined;
      expect((await app.request(url, { method, headers: guest.headers, body })).status).toBe(404);
    }
    expect((await app.request(endpoint + '/invalid', { headers })).status).toBe(404);
    const edit = (data: typeof update) => app.request(url, { method: 'PUT', headers, body: JSON.stringify(data) });
    expect((await edit({ ...update, variables: [{ key: 'MISSING', target: 'both' }] })).status).toBe(409);
    expect((await edit({ ...update, root: name + '/client' })).status).toBe(200);
    const stored = await db.select().from(projectVariables).where(eq(projectVariables.projectId, id));
    const preview = stored.find(row => row.target === 'preview')!;
    expect(preview.encryptedValue).not.toContain(value);
    expect(await symmetricDecrypt({ key: process.env.PROJECT_ENCRYPTION_KEY!, data: preview.encryptedValue })).toBe(value);
    expect((await app.request(url, { method: 'DELETE', headers })).status).toBe(204);
    expect((await app.request(url, { headers })).status).toBe(404);
    expect(await db.select().from(projectVariables).where(eq(projectVariables.projectId, id))).toHaveLength(0);
  } finally {
    await db.delete(projects).where(and(eq(projects.userId, owner.userId), eq(projects.name, name)));
    await helpers.deleteUser(other.id);
    await db.delete(session).where(eq(session.id, login.session.id));
  }
}, 90000);

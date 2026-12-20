import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { eq, inArray } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { tenantRemovalStep } from '../src/integrations/aws/domain-tenant';
import { domains, projects, user } from '../src/models';
import { pendingDomains, projectDomains } from '../src/repositories/domain';
import { finishProjectDeletion, pendingProjectDeletions, projectDisconnections } from '../src/repositories/project-deletion';
import { continueProjectDeletion, deleteProject } from '../src/services/project-deletion';
import { manageDomain } from '../src/services/domain';

test('CloudFront removal waits for the disabled configuration to finish deploying', () => {
  expect(tenantRemovalStep('InProgress', true)).toBe('wait');
  expect(tenantRemovalStep('Deployed', true)).toBe('disable');
  expect(tenantRemovalStep('InProgress', false)).toBe('wait');
  expect(tenantRemovalStep('Deployed', false)).toBe('delete');
  expect(tenantRemovalStep(undefined, false)).toBe('wait');
  expect(tenantRemovalStep('Deployed', undefined)).toBe('wait');
});

async function exampleProject(run: (project: typeof projects.$inferSelect, headers: Headers) => Promise<void>) {
  const id = crypto.randomUUID();
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  await db.insert(user).values({ id, name: 'Deletion test', email: id + '@example.test', workspaceSlug: id });
  try {
    const [project] = await db.insert(projects).values({
      userId: id, name: 'test', githubAccountId: '1', repositoryId: 123, repository: 'example/test',
      branch: 'main', root: './', private: false,
    }).returning();
    const { headers } = await helpers.login({ userId: id });
    headers.set('content-type', 'application/json');
    await run(project, headers);
  } finally {
    await db.delete(user).where(eq(user.id, id));
  }
}

test.skipIf(!process.env.TEST_MARCEL_FEATURES)('only the owner can queue deletion and verified names stay reserved', async () => {
  await exampleProject(async ({ id, userId }, headers) => {
    const hostname = id + '.example.com';
    const projectId = id;
    const mode = 'cloudfront';
    const verifiedAt = new Date();
    const [primary, alias] = await db.insert(domains).values([
      { projectId, hostname, mode, verifiedAt, primary: true },
      { projectId, hostname: 'www.' + hostname, mode, verifiedAt, redirect: true },
      { projectId, hostname: 'draft.' + hostname, mode },
      { projectId, hostname: 'old.' + hostname, mode, verifiedAt, removing: true },
    ]).returning();
    await expect(deleteProject(crypto.randomUUID(), id)).rejects.toMatchObject({ status: 404 });
    expect(await projectDisconnections(id)).toHaveLength(0);
    expect(await projectDomains(id)).toHaveLength(4);
    const details = await (await app.request('/api/projects/' + id, { headers })).json();
    expect(details.customDomains).toEqual([hostname, 'draft.' + hostname, 'old.' + hostname, 'www.' + hostname]);
    expect(await Promise.all([deleteProject(userId, id), deleteProject(userId, id)])).toEqual(['pending', 'pending']);
    expect((await pendingProjectDeletions()).some(p => p.id === id)).toBe(true);
    expect((await pendingDomains()).some(d => d.projectId === id)).toBe(false);
    const rows = await projectDisconnections(id);
    expect(rows).toHaveLength(3);
    expect(rows.at(-1)?.domain.id).toBe(primary.id);
    expect(rows.every(({ domain }) => domain.removing)).toBe(true);
    expect(await finishProjectDeletion(id)).toBeNull();
    await expect(manageDomain(userId, id, { action: 'add', hostname: 'late.' + hostname, mode }))
      .rejects.toMatchObject({ status: 409 });
    const list = await (await app.request('/api/projects', { headers })).json();
    expect(list.projects[0].deletionRequestedAt).toBeTruthy();
    expect(await db.select().from(domains).where(inArray(domains.id, [primary.id, alias.id]))).toHaveLength(2);
  });
}, 30000);

test.skipIf(!process.env.TEST_MARCEL_DOMAIN_CLEANUP)('a verified hostname with no CloudFront tenant is released automatically', async () => {
  await exampleProject(async ({ id }, headers) => {
    await db.insert(domains).values({
      projectId: id, hostname: id + '.example.com', mode: 'cloudfront', verifiedAt: new Date(), primary: true,
    });
    const path = '/api/projects/' + id;
    const res = await app.request(path, { method: 'DELETE', headers });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ status: 'disconnecting' });
    for (let i = 0; i < 30; i++) {
      const [row] = await db.select().from(projects).where(eq(projects.id, id));
      if (!row) break;
      expect(row.deletionError).toBeNull();
      await Bun.sleep(500);
    }
    expect((await app.request(path, { headers })).status).toBe(404);
    expect(await projectDomains(id)).toHaveLength(0);
    expect(await continueProjectDeletion(id)).toBe('deleted');
  });
}, 30000);

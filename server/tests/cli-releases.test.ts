import { expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/config/db';
import { buildJobs, deployments, productionRoutes, projects, user } from '../src/models';
import { issueAgentToken } from '../src/services/cli-auth';

test('production plans are read-only and conflicting route changes cannot both win', async () => {
  const owner = crypto.randomUUID();
  await db.insert(user).values({ id: owner, name: 'Releases', email: owner + '@example.test', workspaceSlug: owner });
  try {
    const [project] = await db.insert(projects).values({
      userId: owner, name: 'release', root: './', repository: 'example/site', repositoryId: 1, githubAccountId: '1',
      branch: 'main', private: false,
    }).returning();
    const projectId = project.id;
    const builds = await db.insert(deployments).values(['1', '2', '3'].map(n => ({
      projectId, repository: project.repository, repositoryId: 1, branch: 'main', root: './', commitSha: n.repeat(40),
      trigger: 'manual' as const, environment: 'production' as const, status: 'ready' as const, commitMessage: n,
      framework: 'Static HTML', previewHost: owner + '-' + n + '.example.test', startedAt: sql`now()`, finishedAt: sql`now()`,
    }))).returning();
    await db.insert(buildJobs).values(builds.map(({ id }) => ({
      deploymentId: id, status: 'succeeded' as const, artifact: { key: id, sha256: 'a'.repeat(64), size: 1 },
    })));
    const { token } = await issueAgentToken(owner, 'test', ['deployments:read', 'deployments:production'], projectId, 1);
    const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    const path = '/api/v1/cli/projects/' + projectId + '/production';
    const read = async () => (await app.request(path, { headers })).json();
    const send = (input: object, suffix = '') => app.request(path + suffix, { method: 'POST', headers, body: JSON.stringify(input) });
    const promote = (i: number, revision: number) => ({
      action: 'promote', requestId: crypto.randomUUID(), revision, deploymentId: builds[i].id,
    });
    const preview = await issueAgentToken(owner, 'agent', ['projects:read', 'deployments:read', 'deployments:preview'], projectId, 1);
    const agentHeaders = { ...headers, authorization: 'Bearer ' + preview.token };
    const deploymentsPath = '/api/v1/cli/projects/' + projectId + '/deployments';
    const rebuild = (environment: string) => app.request(deploymentsPath + '/' + builds[0].id + '/redeploy', {
      method: 'POST', headers: agentHeaders,
      body: JSON.stringify({ environment, requestId: crypto.randomUUID(), restoreCache: true, dryRun: true }),
    });
    expect((await rebuild('production')).status).toBe(403);
    expect(await (await rebuild('preview')).json()).toMatchObject({
      dryRun: true, environment: 'preview', projectId, deploymentId: builds[0].id, commitSha: builds[0].commitSha,
    });
    for (const suffix of ['cancel/plan', 'cancel']) {
      const request = await app.request(deploymentsPath + '/' + builds[0].id + '/' + suffix, {
        method: 'POST', headers: agentHeaders, body: '{}',
      });
      expect(request.status).toBe(403);
    }
    expect((await app.request(deploymentsPath + '?limit=101', { headers })).status).toBe(400);
    expect((await app.request(path + '?limit=0', { headers })).status).toBe(400);
    expect(await db.select().from(deployments).where(eq(deployments.projectId, projectId))).toHaveLength(builds.length);
    expect((await send(promote(0, 0), '/plan')).status).toBe(200);
    expect(await db.select().from(productionRoutes).where(eq(productionRoutes.projectId, projectId))).toHaveLength(0);
    expect((await send(promote(0, 0))).status).toBe(200);
    const rollback = { action: 'rollback', deploymentId: builds[0].id, revision: 2 };
    expect((await send({ ...rollback, deploymentId: builds[1].id, revision: 1 })).status).toBe(409);
    const concurrent = await Promise.all([send(promote(1, 1)), send(promote(2, 1))]);
    expect(concurrent.map(r => r.status).sort()).toEqual([200, 409]);
    expect((await read()).rollback.id).toBe(builds[0].id);
    expect((await send(rollback)).status).toBe(200);
    expect((await send(rollback)).status).toBe(409);
    expect((await read()).production.autoAssign).toBe(false);
    expect((await send({ action: 'resume', revision: 3 })).status).toBe(200);
    const final = await read();
    const page = await (await app.request(path + '?page=2&limit=1', { headers })).json();
    expect(page.hasMore).toBe(true);
    expect(page.releases).toEqual([final.releases[1]]);
    expect(final.production.current.id).toBe(builds[0].id);
    expect(final.production.autoAssign).toBe(true);
    expect(final.releases.map((row: { action: string }) => row.action)).toEqual(['resume', 'rollback', 'promote', 'promote']);
  } finally {
    await db.delete(user).where(eq(user.id, owner));
  }
}, 60_000);

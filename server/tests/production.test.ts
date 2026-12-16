import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { claimExecution, finishExecution } from '../src/repositories/build-execution';
import { claimBuildJob, finishPreparation } from '../src/repositories/build-queue';
import { db } from '../src/config/db';
import { buildJobs, deployments, projects, user } from '../src/models';
import { claimPublication, finishPublication } from '../src/repositories/publication-queue';

const branch = process.env.TEST_BRANCH;

test.skipIf(!branch)('production routing serializes promotions, ignores late builds and protects rollback', async () => {
  const { rows } = await db.$client.query("select current_setting('neon.branch_id') as id");
  expect(rows[0]?.id).toBe(branch!);
  expect(await db.select({ id: buildJobs.deploymentId }).from(buildJobs).limit(1)).toHaveLength(0);
  const owner = crypto.randomUUID();
  const guest = crypto.randomUUID();
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  for (const id of [owner, guest]) {
    await db.insert(user).values({ id, name: 'Release test', email: id + '@example.test', workspaceSlug: id });
  }
  try {
    const { headers } = await helpers.login({ userId: owner });
    headers.set('content-type', 'application/json');
    const other = await helpers.login({ userId: guest });
    other.headers.set('content-type', 'application/json');
    const source = {
      branch: 'main', sha: 'd'.repeat(40), message: 'Release', author: null, date: null, framework: 'Static HTML',
      packageManager: null, installCommand: null, buildCommand: null, outputDirectory: '.',
    };
    const [project] = await db.insert(projects).values({
      userId: owner, name: 'release-test', githubAccountId: '1', repositoryId: 123, repository: 'example/site',
      branch: 'main', root: './', private: false, source,
    }).returning();
    const url = '/api/projects/' + project.id;
    const post = (path: string, input: object) =>
      app.request(url + path, { method: 'POST', headers, body: JSON.stringify(input) });
    const read = async (path: string) => (await app.request(url + path, { headers })).json();
    const route = async () => (await read('')).production;
    const queue = async (stageOnly: boolean) => {
      const response = await post('/deployments', {
        environment: 'production', projectUpdatedAt: project.updatedAt.toISOString(), commitSha: source.sha,
        requestId: crypto.randomUUID(), ...(stageOnly && { stageOnly }),
      });
      expect(response.status).toBe(201);
      return (await response.json()).id as string;
    };
    const finish = async (id: string, error: string | null) => {
      await db.update(deployments).set({ status: 'publishing', startedAt: sql`now()` }).where(eq(deployments.id, id));
      await db.update(buildJobs).set({
        status: 'succeeded', artifact: { key: 'outputs/' + id, size: 123, sha256: 'test' },
      }).where(eq(buildJobs.deploymentId, id));
      const lease = (await claimPublication(id))!;
      expect(await finishPublication(lease, error)).toBe(true);
    };
    const older = await queue(false);
    const newer = await queue(false);
    await finish(newer, null);
    await finish(older, null);
    const initial = await route();
    expect(initial.current.id).toBe(newer);
    expect(initial.current.previewUrl).toBeTruthy();
    expect((await read('')).rollback).toBeNull();
    const staged = await queue(true);
    await finish(staged, null);
    expect(await route()).toEqual(initial);
    const rollback = { action: 'rollback', deploymentId: staged, revision: initial.revision };
    expect((await post('/production', rollback)).status).toBe(409);
    expect((await app.request(url + '/history', { headers: other.headers })).status).toBe(404);
    expect((await app.request(url + '/production', {
      method: 'POST', headers: other.headers, body: JSON.stringify(rollback),
    })).status).toBe(404);
    const promote = (deploymentId: string) => post('/production', {
      action: 'promote', deploymentId, revision: initial.revision, requestId: crypto.randomUUID(),
    });
    const outcomes = await Promise.all([promote(older), promote(staged)]);
    expect(outcomes.map(r => r.status).sort()).toEqual([200, 409]);
    const pending = await queue(false);
    expect((await post('/production', { ...rollback, deploymentId: newer, revision: (await route()).revision })).status).toBe(200);
    await finish(pending, null);
    const paused = await route();
    expect(paused).toMatchObject({ autoAssign: false, current: { id: newer }, pendingId: null, url: initial.url });
    await finish(await queue(false), null);
    expect(await route()).toEqual(paused);
    expect((await post('/production', { action: 'resume', revision: paused.revision })).status).toBe(200);
    await finish(await queue(false), 'Publishing failed.');
    expect(await route()).toMatchObject({ autoAssign: true, current: { id: newer }, pendingId: null });
    const last = await queue(false);
    await finish(last, null);
    expect((await route()).current.id).toBe(last);
    const superseded = await queue(false);
    const stale = (await claimBuildJob('queued'))!;
    expect(stale.deploymentId).toBe(superseded);
    const next = await queue(false);
    expect(await finishPreparation(stale, { status: 'failed', reason: 'Source unavailable.' })).toBe(true);
    expect((await route()).pendingId).toBe(next);
    const preparation = (await claimBuildJob('queued'))!;
    expect(preparation.deploymentId).toBe(next);
    expect(await finishPreparation(preparation, { status: 'prepared', files: 1 })).toBe(true);
    const execution = (await claimExecution(next))!;
    expect(await finishExecution(execution, { error: 'Build failed.' })).toBe(true);
    expect(await route()).toMatchObject({ current: { id: last }, pendingId: null });
    const unavailable = await queue(false);
    const failed = (await claimBuildJob('queued'))!;
    expect(failed.deploymentId).toBe(unavailable);
    expect(await finishPreparation(failed, { status: 'failed', reason: 'Source unavailable.' })).toBe(true);
    expect(await route()).toMatchObject({ current: { id: last }, pendingId: null });
    expect((await read('')).rollback).toMatchObject({ id: newer, commitSha: source.sha });
    const history = await read('/history?view=releases');
    expect(history.items.map((entry: { action: string }) => entry.action))
      .toEqual(['deploy', 'resume', 'rollback', 'promote', 'deploy']);
    expect(history.items[0]).toMatchObject({ actor: 'Release test', previousId: newer, deploymentId: last });
    expect((await read('/history')).items).toHaveLength(10);
    expect((await read('/history?page=2')).items).toHaveLength(0);
    expect((await app.request(url + '/history?page=0', { headers })).status).toBe(400);
  } finally {
    await db.delete(user).where(eq(user.id, owner));
    await db.delete(user).where(eq(user.id, guest));
  }
}, 90000);

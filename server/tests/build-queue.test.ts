import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { auth } from '../src/config/auth';
import { eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { cancelBuild } from '../src/services/cancel-build';
import { reserveBuild, waitingBuilds } from '../src/repositories/orchestration';
import { claimBuildJob, finishPreparation, renewBuildLease } from '../src/repositories/build-queue';
import { claimExecution, finishExecution, recordTask } from '../src/repositories/build-execution';
import { db } from '../src/config/db';
import { listen } from '../src/repositories/notifications';
import { buildJobs, deploymentEvents, deployments, projects, user } from '../src/models';
import { getDeployment, queueDeployment } from '../src/services/deployment';
import { claimPublication, finishPublication } from '../src/repositories/publication-queue';
import { previewUrl } from '../src/config/preview';

const branch = process.env.TEST_BRANCH;

describe.skipIf(!branch)('deployment worker on Neon', () => {
  const userId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const sha = 'a'.repeat(40);
  let projectUpdatedAt: string;

  beforeAll(async () => {
    const { rows } = await db.$client.query("select current_setting('neon.branch_id') as id");
    expect(rows[0]?.id).toBe(branch!);
    expect(await db.select({ id: buildJobs.deploymentId }).from(buildJobs).limit(1)).toHaveLength(0);
    projectUpdatedAt = await createWorkspace(userId, projectId);
  }, 30000);

  async function createWorkspace(userId: string, projectId: string) {
    const [project] = await db.transaction(async tx => {
      await tx.insert(user).values({ id: userId, name: 'Test', email: `${userId}@example.test`, workspaceSlug: userId });
      return tx.insert(projects).values({
        id: projectId, userId, name: 'site', githubAccountId: '1', repositoryId: 1,
        repository: 'example/site', private: false, branch: 'main', root: './',
        source: {
          branch: 'main', sha, message: 'Initial site', author: null, date: null, framework: 'Static HTML',
          packageManager: null, installCommand: null, buildCommand: null, outputDirectory: '.',
        },
      }).returning({ updatedAt: projects.updatedAt });
    });
    return project.updatedAt.toISOString();
  }

  afterEach(async () => {
    if (projectUpdatedAt) await db.delete(deployments).where(eq(deployments.projectId, projectId));
  });

  afterAll(async () => {
    if (projectUpdatedAt) await db.delete(user).where(eq(user.id, userId));
  });

  async function enqueue() {
    const { deployment } = await queueDeployment(userId, projectId, {
      requestId: crypto.randomUUID(), environment: 'preview', commitSha: sha, projectUpdatedAt,
    });
    return deployment.id;
  }

  async function history(id: string) {
    const events = await db.select({ status: deploymentEvents.status }).from(deploymentEvents)
      .where(eq(deploymentEvents.deploymentId, id)).orderBy(deploymentEvents.sequence);
    return events.map(event => event.status);
  }

  test('waiting builds fill open slots with the oldest eligible job per workspace', async () => {
    const first = await enqueue();
    const second = await enqueue();
    const others = [crypto.randomUUID(), crypto.randomUUID()];
    try {
      const jobs: string[] = [];
      for (const owner of others) {
        const project = crypto.randomUUID();
        const updatedAt = await createWorkspace(owner, project);
        const { deployment } = await queueDeployment(owner, project, {
          requestId: crypto.randomUUID(), environment: 'preview', commitSha: sha, projectUpdatedAt: updatedAt,
        });
        jobs.push(deployment.id);
      }
      expect(await waitingBuilds()).toEqual([{ id: first }, { id: jobs[0] }]);
      const lease = (await reserveBuild(first))!;
      expect(await waitingBuilds()).toEqual([{ id: jobs[0] }]);
      expect(await reserveBuild(jobs[0])).toBeTruthy();
      expect(await waitingBuilds()).toEqual([]);
      await finishPreparation(lease, { status: 'failed', reason: 'Missing source' });
      expect(await waitingBuilds()).toEqual([{ id: second }]);
      await db.update(buildJobs).set({ availableAt: sql`now() + interval '1 hour'` }).where(eq(buildJobs.deploymentId, second));
      expect(await waitingBuilds()).toEqual([{ id: jobs[1] }]);
    } finally {
      for (const id of others) await db.delete(user).where(eq(user.id, id));
    }
  }, 30000);

  test('duplicate queue deliveries and competing jobs reserve one workspace slot', async () => {
    const first = await enqueue();
    const second = await enqueue();
    const attempts = await Promise.all([reserveBuild(first), reserveBuild(first), reserveBuild(second)]);
    const claims = attempts.filter(job => job !== null);
    expect(claims).toHaveLength(1);
    const claimed = claims[0]!;
    const waiting = claimed.deploymentId === first ? second : first;
    expect(await history(claimed.deploymentId)).toEqual(['queued', 'preparing']);
    expect(await history(waiting)).toEqual(['queued']);
    await finishPreparation(claimed, { status: 'failed', reason: 'Missing source' });
    expect(await reserveBuild(claimed.deploymentId)).toBeNull();
    expect((await reserveBuild(waiting))?.deploymentId).toBe(waiting);
  }, 30000);

  test('only the owner can cancel and a canceled job cannot resume or publish', async () => {
    const id = await enqueue();
    const path = '/api/projects/' + projectId + '/deployments/' + id + '/cancel';
    const request = { method: 'POST', body: '{}' };
    expect((await app.request(path, request)).status).toBe(401);
    await expect(cancelBuild(crypto.randomUUID(), projectId, id)).rejects.toThrow('Deployment not found');
    const lease = (await reserveBuild(id))!;
    const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
    const { headers } = await helpers.login({ userId });
    headers.set('content-type', 'application/json');
    for (let i = 0; i < 2; i++) expect((await app.request(path, { ...request, headers })).status).toBe(200);
    expect(await finishPreparation(lease, { status: 'prepared', files: 1 })).toBe(false);
    expect(await claimExecution(id)).toBeNull();
    expect(await claimPublication(id)).toBeNull();
    expect(await history(id)).toEqual(['queued', 'preparing', 'canceled']);
    const queued = await enqueue();
    await cancelBuild(userId, projectId, queued);
    expect(await reserveBuild(queued)).toBeNull();
  }, 30000);

  test('concurrent viewers share a connection and only receive their own channel', async () => {
    const first = await enqueue();
    const second = await enqueue();
    const channels = [first, second].map(id => 'marcel_' + id.replaceAll('-', ''));
    const received: string[] = [];
    const delivered = Promise.withResolvers<void>();
    const dropped = () => { received.push('disconnected'); delivered.resolve(); };
    const viewers = await Promise.all([
      listen(first, () => received.push('closed'), dropped),
      listen(first, () => received.push('first'), dropped),
      listen(second, () => { received.push('second'); delivered.resolve(); }, dropped),
    ]);
    try {
      const sessions = await db.$client.query(
        'select pid from pg_stat_activity where datname = current_database() and query = any($1::text[])',
        [channels.map(name => 'LISTEN ' + name)],
      );
      expect(sessions.rows).toHaveLength(1);
      await viewers[0].end();
      for (const name of channels) await db.$client.query("select pg_notify($1, '')", [name]);
      await delivered.promise;
      expect(received).toEqual(['first', 'second']);

      const closing = viewers[2].end();
      const resumed = Promise.withResolvers<void>();
      viewers.push(await listen(second, () => { received.push('resumed'); resumed.resolve(); }, dropped));
      await closing;
      await db.$client.query("select pg_notify($1, '')", [channels[1]]);
      await resumed.promise;
      expect(received).toEqual(['first', 'second', 'resumed']);
    } finally {
      await Promise.all(viewers.map(viewer => viewer.end()));
    }
  }, 30000);

  test('streams only to the owner and resumes after the last event without a gap', async () => {
    const id = await enqueue();
    const path = '/api/projects/' + projectId + '/deployments/' + id + '/events';
    expect((await app.request(path)).status).toBe(401);
    const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
    const { headers } = await helpers.login({ userId });
    const response = await app.request(path, { headers });
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    const first = (await reader.read()).value!;
    expect(first).toContain('"queued"');
    const lease = (await claimBuildJob('queued'))!;
    expect((await reader.read()).value).toContain('"preparing"');
    await reader.cancel();
    const reason = 'Missing source';
    await finishPreparation(lease, { status: 'failed', reason });
    headers.set('Last-Event-ID', first.match(/id: (\d+)/)![1]);
    const resumed = await (await app.request(path, { headers })).text();
    expect(resumed).not.toContain('"queued"');
    expect(resumed).toContain('"preparing"');
    expect(resumed).toContain(reason);
  }, 30000);

  test('the standalone worker records an inaccessible installation and leaves the next job queued', async () => {
    const first = await enqueue();
    const second = await enqueue();
    await db.update(deployments).set({ githubInstallationId: 1 }).where(eq(deployments.id, first));
    const worker = Bun.spawn([process.execPath, 'run', 'worker', '--once'], {
      cwd: import.meta.dir + '/..', stdout: 'pipe', stderr: 'pipe',
      env: { ...process.env, GITHUB_APP_PRIVATE_KEY_PATH: '', MARCEL_BUILD_STACK: '' },
    });
    expect(await worker.exited).toBe(1);
    expect(await history(first)).toEqual(['queued', 'preparing', 'failed']);
    const [failed] = await db.select().from(deployments).where(eq(deployments.id, first));
    const [job] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, first));
    expect(failed.status).toBe('failed');
    expect(failed.finishedAt).toBeTruthy();
    expect(failed.failureReason).toContain('GitHub App installation');
    expect(job).toMatchObject({ status: 'failed', leaseToken: null, leaseExpiresAt: null, lastError: failed.failureReason });
    expect(await history(second)).toEqual(['queued']);
  }, 30000);

  test('only one worker can claim a deployment and record its start', async () => {
    const id = await enqueue();
    const results = await Promise.all([claimBuildJob('queued'), claimBuildJob('queued')]);
    const claims = results.filter(job => job !== null);
    expect(claims).toHaveLength(1);
    const [claim] = claims;
    expect(claim).toMatchObject({ deploymentId: id, attempts: 1 });
    const [job] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, id));
    expect(job).toMatchObject({ leaseToken: claim.leaseToken, attempts: 1, status: 'running' });
    expect(claim).toMatchObject({ root: './', commitSha: sha, repositoryId: 1 });
    expect(job.leaseToken).toBeTruthy();
    expect(job.leaseExpiresAt!.getTime()).toBeGreaterThan(job.updatedAt.getTime());
    const [deployment] = await db.select().from(deployments).where(eq(deployments.id, id));
    expect(deployment).toMatchObject({ status: 'preparing', startedAt: job.updatedAt, finishedAt: null, commitSha: sha });
    expect(await history(id)).toEqual(['queued', 'preparing']);
    expect(await claimBuildJob('expired')).toBeNull();
  }, 30000);

  test('skips locked, delayed and canceled deployments and takes the oldest eligible job', async () => {
    const locked = await enqueue();
    const delayed = await enqueue();
    const canceled = await enqueue();
    const next = await enqueue();
    await db.update(buildJobs).set({ availableAt: sql`now() + interval '1 hour'` }).where(eq(buildJobs.deploymentId, delayed));
    await db.update(deployments).set({ status: 'canceled', finishedAt: sql`now()` }).where(eq(deployments.id, canceled));
    await db.transaction(async tx => {
      await tx.select().from(buildJobs).where(eq(buildJobs.deploymentId, locked)).for('update');
      expect((await claimBuildJob('queued'))?.deploymentId).toBe(next);
    });
    expect((await claimBuildJob('queued'))?.deploymentId).toBe(locked);
    expect(await claimBuildJob('queued')).toBeNull();
    expect(await history(delayed)).toEqual(['queued']);
    expect(await history(canceled)).toEqual(['queued']);
  }, 30000);

  test('serializes workspace builds and resumes the same task after a worker restart', async () => {
    const first = await enqueue();
    const second = await enqueue();
    for (const id of [first, second]) {
      const job = (await claimBuildJob('queued'))!;
      expect(job.deploymentId).toBe(id);
      expect(await finishPreparation(job, { status: 'prepared', files: 1 })).toBe(true);
    }
    const claims = await Promise.all([claimExecution(null), claimExecution(null)]);
    const running = claims.filter(job => job !== null);
    expect(running).toHaveLength(1);
    const [build] = running;
    const next = build.deploymentId === first ? second : first;
    expect(await claimExecution(next)).toBeNull();
    const task = 'test-task-' + crypto.randomUUID();
    expect(await recordTask(build, task)).toBe(true);
    expect(await renewBuildLease(build)).toBe(true);
    await db.update(buildJobs).set({ leaseExpiresAt: sql`now() - interval '1 second'` })
      .where(eq(buildJobs.deploymentId, build.deploymentId));
    const resumed = (await claimExecution(null))!;
    expect(resumed).toMatchObject({ taskArn: task, attempts: 1, buildStartedAt: build.buildStartedAt });
    expect(resumed.leaseToken).not.toBe(build.leaseToken);
    expect(await recordTask(build, 'stale')).toBe(false);
    expect(await finishExecution(build, { error: 'stale' })).toBe(false);
    expect(await finishExecution(resumed, { error: 'Build failed' })).toBe(true);
    expect(await history(build.deploymentId)).toEqual(['queued', 'preparing', 'preparing', 'building', 'failed']);
    const nextBuild = (await claimExecution(null))!;
    expect(nextBuild.deploymentId).toBe(next);
    const artifact = { key: 'outputs/' + next, size: 123, sha256: 'test-checksum' };
    expect(await finishExecution(nextBuild, { artifact })).toBe(true);
    expect(await finishExecution(nextBuild, { error: 'replay' })).toBe(false);
    const [stored] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, next));
    expect(stored).toMatchObject({ artifact, status: 'succeeded', leaseToken: null, leaseExpiresAt: null });
    expect(await history(next)).toEqual(['queued', 'preparing', 'preparing', 'building', 'publishing']);
    expect(await claimExecution(null)).toBeNull();
    const publish = (await claimPublication(next))!;
    expect(publish.artifact).toEqual(artifact);
    expect((await getDeployment(userId, projectId, next, true))?.previewUrl).toBeNull();
    expect((await app.request(previewUrl(publish.host))).status).toBe(404);
    expect(await renewBuildLease(publish)).toBe(true);
    expect(await claimPublication(null)).toBeNull();
    await db.update(buildJobs).set({ leaseExpiresAt: sql`now() - interval '1 second'` }).where(eq(buildJobs.deploymentId, next));
    const recovered = (await claimPublication(null))!;
    expect(recovered.host).toBe(publish.host);
    expect(await finishPublication(publish, 'stale')).toBe(false);
    expect(await finishPublication(recovered, null)).toBe(true);
    expect((await getDeployment(userId, projectId, next, true))?.previewUrl).toBe(previewUrl(publish.host));
    expect((await getDeployment(userId, projectId, build.deploymentId, false))?.previewUrl).toBeNull();
    expect(await claimPublication(next)).toBeNull();
    expect(await history(next)).toEqual(['queued', 'preparing', 'preparing', 'building', 'publishing', 'ready']);
  }, 30000);

  test('an expired lease can be replaced once without restarting the deployment', async () => {
    const id = await enqueue();
    const original = (await claimBuildJob('queued'))!;
    const [before] = await db.select().from(deployments).where(eq(deployments.id, id));
    await db.update(buildJobs).set({ leaseExpiresAt: sql`now() - interval '1 second'` }).where(eq(buildJobs.deploymentId, id));
    expect(await renewBuildLease(original)).toBe(false);
    const recovered = (await claimBuildJob('expired'))!;
    expect(recovered).toMatchObject({ deploymentId: id, attempts: 2 });
    expect(recovered.leaseToken).not.toBe(original.leaseToken);
    expect(await renewBuildLease(original)).toBe(false);
    expect(await finishPreparation(original, { status: 'failed', reason: 'Expired' })).toBe(false);
    expect(await finishPreparation(original, { status: 'prepared', files: 1 })).toBe(false);
    expect(await renewBuildLease(recovered)).toBe(true);
    expect(await claimBuildJob('expired')).toBeNull();
    const [after] = await db.select().from(deployments).where(eq(deployments.id, id));
    expect(after.startedAt).toEqual(before.startedAt);
    expect(await history(id)).toEqual(['queued', 'preparing']);
  }, 30000);
});

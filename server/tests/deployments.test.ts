import { symmetricDecrypt } from 'better-auth/crypto';
import { createImportedProject, getProject } from '../src/services/project';
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { and, eq, gt, sql } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { buildJobs, deploymentEvents, deployments, projects, user } from '../src/models';

const branch = process.env.TEST_BRANCH;

describe.skipIf(!branch)('deployment storage on Neon', () => {
  const userId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const source = { repositoryId: 123, repository: 'example/site', branch: 'main', root: 'web' };
  const deployment = {
    ...source, projectId, environment: 'preview', trigger: 'manual',
    commitSha: 'a'.repeat(40), commitMessage: 'Initial site', framework: 'Vite', buildCommand: 'bun run build',
  } as const;
  let created = false;

  beforeAll(async () => {
    const { rows } = await db.$client.query("select current_setting('neon.branch_id') as id");
    expect(rows[0]?.id).toBe(branch!);
    await db.transaction(async tx => {
      await tx.insert(user).values({ id: userId, name: 'Test', email: `${userId}@example.test`, workspaceSlug: userId });
      await tx.insert(projects).values({ ...source, id: projectId, userId, name: 'site', githubAccountId: '1', private: false });
    });
    created = true;
  }, 30000);

  afterAll(async () => {
    if (created) await db.delete(user).where(eq(user.id, userId));
  });

  test('concurrent requests queue the selected revision with one event and one job', async () => {
    const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
    const { headers } = await helpers.login({ userId });
    headers.set('content-type', 'application/json');
    const [project] = await db.insert(projects).values({
      ...source, repositoryId: 456, userId, name: 'manual', githubAccountId: '1', private: true,
    }).returning();
    const url = `/api/projects/${project.id}/deployments`;
    const input = {
      requestId: crypto.randomUUID(), commitSha: deployment.commitSha,
      projectUpdatedAt: project.updatedAt.toISOString(), environment: 'preview',
    };
    const submit = (data: object) => app.request(url, { method: 'POST', headers, body: JSON.stringify(data) });
    expect((await submit(input)).status).toBe(409);
    await db.update(projects).set({ source: {
      branch: 'feature', sha: input.commitSha, message: 'Add site', author: null, date: null,
      framework: 'Vite', packageManager: 'bun', installCommand: 'bun install',
      buildCommand: 'bun run build', outputDirectory: 'dist',
    } }).where(eq(projects.id, project.id));
    expect((await submit({ ...input, buildCommand: 'override' })).status).toBe(400);
    expect((await submit({ ...input, commitSha: 'b'.repeat(40) })).status).toBe(409);
    expect((await submit({ ...input, environment: 'both' })).status).toBe(400);
    const responses = await Promise.all([submit(input), submit(input)]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 201]);
    const [first, second] = await Promise.all(responses.map(r => r.json()));
    expect(first).toEqual(second);
    expect(first).toMatchObject({ branch: 'feature', commitSha: input.commitSha, status: 'queued' });
    expect((await submit({ ...input, environment: 'production' })).status).toBe(409);
    const records = await db.select().from(deployments).where(eq(deployments.projectId, project.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: first.id, trigger: 'manual', repositoryId: 456, root: 'web' });
    const events = await db.select().from(deploymentEvents).where(eq(deploymentEvents.deploymentId, first.id));
    expect(events.map(event => event.status)).toEqual(['queued']);
    const jobs = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, first.id));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ status: 'queued', attempts: 0 });
    const next = await submit({ ...input, requestId: crypto.randomUUID(), environment: 'production' });
    expect(next.status).toBe(201);
    const production = await next.json();
    expect(production.id).not.toBe(first.id);
    const overview = await (await app.request('/api/projects', { headers })).json();
    expect(overview.projects).toContainEqual(expect.objectContaining({ id: project.id, latestStatus: 'queued' }));
    expect(overview.projects).toContainEqual(expect.objectContaining({ id: projectId, latestStatus: null }));
    const cards = await (await app.request('/api/projects?view=cards&q=MANU&status=queued', { headers })).json();
    expect(cards.deployments).toBeUndefined();
    expect(cards.projects).toMatchObject([{
      id: project.id, framework: 'Vite', latestId: production.id, environment: 'production',
      commitMessage: production.commitMessage, productionUrl: null,
    }]);
    const history = await (await app.request(`/api/projects/${project.id}/history?environment=preview&q=feat&days=1`, { headers })).json();
    expect(history.items).toMatchObject([{ id: first.id }]);
    expect((await app.request('/api/projects?status=unknown', { headers })).status).toBe(400);
    expect(overview.deployments.map((item: { id: string }) => item.id)).toEqual([production.id, first.id]);
    expect(overview.deployments[0]).toMatchObject({ projectId: project.id, environment: 'production', status: 'queued' });
  }, 30000);

  test('importing the same source twice schedules one production build with only its own variables', async () => {
    const revision = { branch: 'release', sha: 'd'.repeat(40) };
    const input = {
      name: 'imported', root: 'client', repositoryId: 987, githubAccountId: '1', revision,
      variables: [
        { key: 'TOKEN', target: 'preview', value: 'preview only' },
        { key: 'TOKEN', target: 'production', value: 'live only' },
        { key: 'TITLE', target: 'both', value: 'Shared' },
      ],
    } as const;
    const resolved = {
      repository: 'example/app', branch: 'main', private: false, githubInstallationId: null,
      source: { ...revision, message: 'Initial build', author: null, date: null, framework: 'Next.js',
        packageManager: 'bun', installCommand: 'bun install', buildCommand: 'bun run build', outputDirectory: '.next' },
    };
    const submit = () => createImportedProject(userId, { ...input, variables: [...input.variables] }, resolved);
    const results = await Promise.all([submit(), submit()]);
    const first = results.find(result => result?.created);
    if (!first?.created) throw new Error('Import failed');
    expect(results).toContainEqual({ id: first.id, created: false });
    const project = await getProject(userId, first.id);
    expect(project.production.pendingId).toBe(first.deploymentId);
    expect(project.deployments).toMatchObject([{
      id: first.deploymentId, environment: 'production', status: 'queued', commitSha: revision.sha, branch: 'release',
    }]);
    const [job] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, first.deploymentId));
    expect(job.variables.map(v => v.key).sort()).toEqual(['TITLE', 'TOKEN']);
    const token = job.variables.find(v => v.key === 'TOKEN')!;
    expect(await symmetricDecrypt({ key: process.env.PROJECT_ENCRYPTION_KEY!, data: token.encryptedValue })).toBe('live only');
    expect(JSON.stringify(project)).not.toContain('live only');
    expect(await createImportedProject(userId, { ...input, repositoryId: 988, variables: [] }, resolved)).toBeNull();
  }, 30000);

  test('deduplicates a request but permits a new deployment of the same commit', async () => {
    const requestId = crypto.randomUUID();
    const [first] = await db.insert(deployments).values({ ...deployment, requestId }).returning();
    expect(first.status).toBe('queued');
    await expect(db.insert(deployments).values({ ...deployment, requestId }).execute())
      .rejects.toMatchObject({ cause: { constraint: 'deployments_project_request' } });

    const [second] = await db.insert(deployments).values({
      ...deployment, trigger: 'redeploy', environment: 'production', requestId: crypto.randomUUID(),
    }).returning();
    expect(second.id).not.toBe(first.id);
    await db.update(projects).set({ root: 'client' }).where(eq(projects.id, projectId));
    const [snapshot] = await db.select().from(deployments).where(eq(deployments.id, first.id));
    expect(snapshot).toMatchObject(deployment);
  }, 30000);

  test('retains ordered status events and a single retryable job per deployment', async () => {
    const [{ id }] = await db.insert(deployments).values(deployment).returning();
    const job = eq(buildJobs.deploymentId, id);
    const [queued] = await db.insert(buildJobs).values({ deploymentId: id }).returning();
    expect(queued).toMatchObject({ status: 'queued', attempts: 0 });
    await expect(db.insert(buildJobs).values({ deploymentId: id }).execute())
      .rejects.toMatchObject({ cause: { code: '23505' } });
    await expect(db.update(buildJobs).set({ status: 'running' }).where(job).execute())
      .rejects.toMatchObject({ cause: { constraint: 'build_jobs_lease' } });
    await expect(db.update(buildJobs).set({ attempts: -1 }).where(job).execute())
      .rejects.toMatchObject({ cause: { constraint: 'build_jobs_attempts' } });
    await db.update(buildJobs).set({
      status: 'running', attempts: 1, leaseToken: crypto.randomUUID(), leaseExpiresAt: sql`now() + interval '1 minute'`,
    }).where(job);
    const [retry] = await db.update(buildJobs).set({
      status: 'queued', leaseToken: null, leaseExpiresAt: null, lastError: 'Worker stopped',
    }).where(job).returning();
    expect(retry).toMatchObject({ status: 'queued', attempts: 1 });

    const steps = ['queued', 'preparing', 'building', 'publishing', 'ready'] as const;
    const [first] = await db.insert(deploymentEvents).values(steps.map(status => ({ deploymentId: id, status }))).returning();
    const events = await db.select().from(deploymentEvents)
      .where(and(eq(deploymentEvents.deploymentId, id), gt(deploymentEvents.sequence, first.sequence)))
      .orderBy(deploymentEvents.sequence);
    expect(events.map(event => event.status)).toEqual(steps.slice(1));
    await db.delete(deployments).where(eq(deployments.id, id));
    expect(await db.select().from(buildJobs).where(job)).toHaveLength(0);
    expect(await db.select().from(deploymentEvents).where(eq(deploymentEvents.deploymentId, id))).toHaveLength(0);
  }, 30000);

  test('rejects invalid snapshots, statuses and timestamps', async () => {
    const insert = (changes: Partial<typeof deployments.$inferInsert>) =>
      db.insert(deployments).values({ ...deployment, ...changes }).execute();
    await expect(insert({ commitSha: 'main' })).rejects.toMatchObject({ cause: { constraint: 'deployments_commit_sha' } });
    await expect(insert({ status: 'building' })).rejects.toMatchObject({ cause: { constraint: 'deployments_started' } });
    await expect(insert({ status: 'failed' })).rejects.toMatchObject({ cause: { constraint: 'deployments_finished' } });
    await expect(insert({ status: 'canceled', finishedAt: new Date(0) }))
      .rejects.toMatchObject({ cause: { constraint: 'deployments_time_order' } });
    await expect(db.insert(deployments).values({ ...deployment, status: sql`'unknown'` }).execute())
      .rejects.toMatchObject({ cause: { code: '22P02' } });
    await db.insert(deployments).values([
      { ...deployment, status: 'canceled', finishedAt: sql`now()` },
      { ...deployment, status: 'failed', finishedAt: sql`now()`, failureReason: 'Source unavailable' },
      { ...deployment, status: 'ready', startedAt: sql`now()`, finishedAt: sql`now()` },
    ]);
  }, 30000);
});

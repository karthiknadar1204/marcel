import { expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/config/db';
import { deploymentEvents, deployments, projects, requests, user } from '../src/models';
import { issueAgentToken, type CliScope } from '../src/services/cli-auth';

test('runtime scopes, request filters, trace relationships and deployment metrics use the same retained data', async () => {
  const owner = crypto.randomUUID();
  await db.insert(user).values({ id: owner, name: 'Runtime', email: owner + '@example.test', workspaceSlug: owner });
  try {
    const [first, second] = await db.insert(projects).values([1, 2].map(repositoryId => ({
      userId: owner, name: 'runtime-' + repositoryId, root: './', repository: 'example/site' + repositoryId,
      repositoryId, githubAccountId: '1', branch: 'main', private: false,
    }))).returning();
    const [live, prior, other] = await db.insert(deployments).values([first, first, second].map((project, i) => ({
      projectId: project.id, repository: project.repository, repositoryId: project.repositoryId, branch: 'main', root: './',
      commitSha: String(i).repeat(40), trigger: 'manual' as const, environment: 'production' as const, status: 'ready' as const,
      commitMessage: 'test', framework: 'Next.js', startedAt: sql`now()`, finishedAt: sql`now()`,
    }))).returning();
    const startedAt = new Date(Date.now() - 25000);
    const traceId = 'b'.repeat(32);
    const root = 'a'.repeat(16);
    const record = { projectId: first.id, deploymentId: live.id, traceId, startedAt, method: 'GET', path: '/api', root };
    const [error] = await db.insert(requests).values([
      { ...record, requestId: crypto.randomUUID(), status: 500, duration: 1500, invocation: 1800, init: 0,
        logs: [{ offset: 3, level: 'info', message: 'query' }, { offset: 10, level: 'error', message: 'failed' }],
        spans: [{ id: 'f'.repeat(16), parent: root, kind: 'database', name: 'select', duration: 1250, start: 10, error: true }] },
      { ...record, requestId: crypto.randomUUID(), status: 503, duration: 100, invocation: 200, failure: 'timeout' },
      { ...record, requestId: crypto.randomUUID(), status: 404, traceId: null, path: '/missing' },
      { ...record, requestId: crypto.randomUUID(), deploymentId: prior.id, status: 200, duration: 20, traceId: null },
      { ...record, requestId: crypto.randomUUID(), projectId: second.id, deploymentId: other.id, status: 200 },
      { ...record, requestId: crypto.randomUUID(), startedAt: new Date(Date.now() - 8 * 86400000), status: 500 },
    ]).returning();
    async function client(scopes: CliScope[]) {
      const { token } = await issueAgentToken(owner, 'runtime test', scopes, first.id, 1);
      return (id: string, path: string) => app.request('/api/v1/cli/projects/' + id + '/runtime/' + path,
        { headers: { authorization: 'Bearer ' + token } });
    }
    const basic = await client(['deployments:read']);
    const deployment = '/api/v1/cli/projects/' + first.id + '/deployments/' + live.id;
    await db.insert(deploymentEvents).values({ deploymentId: live.id, status: 'ready', message: 'private build output' });
    for (const canRead of [false, true]) {
      const scopes: CliScope[] = ['deployments:read'];
      if (canRead) scopes.push('logs:read');
      const { token } = await issueAgentToken(owner, 'build', scopes, first.id, 1);
      const headers = { authorization: 'Bearer ' + token };
      expect((await app.request(deployment + '?logs=1', { headers })).status).toBe(canRead ? 200 : 403);
      const stream = await (await app.request(deployment + '/events', { headers })).text();
      expect(stream).toContain('"status":"ready"');
      expect(stream.includes('private build output')).toBe(canRead);
    }
    const runtime = await client(['observability:read', 'logs:read']);
    const logsOnly = await client(['logs:read']);
    const metricsOnly = await client(['observability:read']);
    expect((await logsOnly(first.id, 'metrics')).status).toBe(403);
    expect((await logsOnly(first.id, 'traces?range=60')).status).toBe(200);
    for (const path of ['logs', 'events', 'traces', error.requestId]) {
      expect((await metricsOnly(first.id, path)).status).toBe(403);
    }
    for (const path of ['logs', 'events', 'metrics', 'cdn', 'traces', error.requestId]) {
      expect((await basic(first.id, path)).status).toBe(403);
      expect((await runtime(second.id, path)).status).toBe(403);
    }
    const read = async (path: string) => {
      const response = await runtime(first.id, path);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toContain('no-store');
      return response.json();
    };
    expect((await runtime(first.id, 'logs?range=10081')).status).toBe(400);
    expect((await runtime(first.id, 'logs?range=30&status=600')).status).toBe(400);
    expect((await runtime(first.id, 'logs?range=30&deployment=' + other.id)).status).toBe(404);
    expect((await runtime(first.id, 'metrics?range=30&compare=' + prior.id)).status).toBe(400);
    const logs = await read('logs?range=60&level=error');
    expect(logs.rows).toHaveLength(1);
    expect(logs.rows[0].logs).toEqual([{ offset: 10, level: 'error', message: 'failed' }]);
    const traces = await read('traces?range=60&status=500&minimum=1000');
    expect(traces.rows.map((item: typeof error) => item.requestId)).toEqual([error.requestId]);
    const page = await read('traces?range=60&status=5xx&limit=1');
    const next = await read('traces?range=60&status=5xx&limit=1&cursor=' + page.next);
    expect(next.next).toBeNull();
    expect(next.rows[0].requestId).not.toBe(page.rows[0].requestId);
    const detail = await read(error.requestId);
    expect(detail.linked).toHaveLength(1);
    expect(detail.spans[0].parent).toBe(root);
    expect(detail.logs).toHaveLength(2);
    const metrics = await read('metrics?range=10080&routes=1&deployment=' + live.id + '&compare=' + prior.id);
    expect(metrics.totals).toMatchObject({ total: 3, timed: 2, p50: 800, cold: 1, invocations: 2, timeout: 1, failed: 2, clientErrors: 1 });
    expect(metrics.totals.p95).toBeCloseTo(1430);
    expect(metrics.routes[0]).toMatchObject({ path: '/api', total: 2 });
    expect(metrics.comparison.start).toBe(metrics.start);
    expect(metrics.comparison.totals).toMatchObject({ total: 1, p95: 20 });
    expect((await read('metrics?range=60&environment=preview')).totals).toMatchObject({ total: 0, p95: null });
  } finally {
    await db.delete(user).where(eq(user.id, owner));
  }
}, 60000);

import { expect, test } from 'bun:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { db } from '../src/config/db';
import { listen } from '../src/repositories/deployment-events';
import { requestDetails, runtimePage } from '../src/repositories/runtime';
import { runtimeQuery } from '../src/validators/runtime';

const deployment = process.env.TEST_RUNTIME_PREVIEW;

test.skipIf(!deployment)('the Next.js diagnostics preview links console errors, database and downstream requests', async () => {
  const { rows: [preview] } = await db.$client.query(`
    select p.id, p.user_id, d.preview_host from projects p join deployments d on p.id = d.project_id
    where d.id = $1 and d.status = 'ready' and d.environment = 'preview' and d.branch = 'preview/observability'
  `, [deployment]);
  expect(preview.preview_host).toMatch(/^[a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws$/);
  const { id, user_id: owner } = preview;
  let changes = 0;
  const listener = await listen(id, () => { changes++; }, () => {});
  try {
    const secret = crypto.randomUUID();
    const head = await fetch(`https://${preview.preview_host}/api/time`, { method: 'HEAD', redirect: 'error' });
    expect(head.status).toBe(200);
    expect(head.headers.has('x-marcel-request-id')).toBe(true);
    const records = [];
    for (const suffix of ['', '&throw=1']) {
      const response = await fetch(`https://${preview.preview_host}/api/diagnostics?token=${secret}${suffix}`, {
        signal: AbortSignal.timeout(15000), redirect: 'error',
      });
      const body = await response.text();
      expect(response.status).toBe(suffix ? 500 : 200);
      const requestId = response.headers.get('x-marcel-request-id')!;
      const traceId = response.headers.get('x-marcel-trace-id')!;
      expect(traceId).toMatch(/^[0-9a-f]{32}$/);
      const result = response.ok ? JSON.parse(body) : null;
      if (result) expect(result.traceId).toBe(traceId);
      records.push({ requestId, traceId, status: response.status, downstream: result?.downstreamRequest });
    }
    const deadline = Date.now() + 65000;
    for (const { downstream, ...record } of records) {
      let result;
      do {
        await sleep(1000);
        result = await requestDetails(owner, id, record.requestId);
        if (result?.memory && result.status && (record.status === 500 || result.linked.length)) break;
      } while (Date.now() < deadline);
      expect(result).toMatchObject({ ...record, path: '/api/diagnostics', failure: null, deploymentId: deployment });
      expect(JSON.stringify(result)).not.toContain(secret);
      expect(result!.spans.some(s => s.kind === 'database' && s.duration > 0)).toBe(true);
      expect(result!.logs.some(line => line.message.includes('Computing the preview total'))).toBe(true);
      if (record.status === 500) {
        expect(result!.logs.some(line => line.level === 'error')).toBe(true);
      } else {
        expect(result!.spans.some(s => s.kind === 'http')).toBe(true);
        expect(result!.linked.some(child => child.requestId === downstream && child.path === '/api/time' &&
          result!.spans.some(s => s.id === child.parent))).toBe(true);
      }
    }
    const filters = runtimeQuery.parse({
      deployment, level: 'error', environment: 'preview', path: '/api/diagnostics', status: '5xx', q: records[1].traceId,
    });
    const { stats, rows } = await runtimePage(owner, id, filters);
    expect(stats?.totals).toMatchObject({ total: 1, failed: 1, invocations: 1 });
    expect(rows[0].requestId).toBe(records[1].requestId);
    expect(changes).toBeGreaterThan(0);
  } finally {
    await listener.end();
  }
}, 105000);

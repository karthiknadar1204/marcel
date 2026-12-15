import { expect, test } from 'bun:test';
import app from '../src/app';
import { db } from '../src/config/db';
import { requestDetails, runtimePage } from '../src/repositories/runtime';
import { collectInvocations, runtimeSource } from '../src/services/runtime-events';
import { runtimeQuery } from '../src/validators/runtime';

test('project runtime endpoints reject signed-out readers', async () => {
  const path = '/api/projects/' + crypto.randomUUID() + '/runtime';
  for (const suffix of ['', '/events', '/' + crypto.randomUUID()]) {
    const response = await app.request(path + suffix);
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toContain('no-store');
  }
});

test('runtime source uses published function versions and rejects invalid streams', () => {
  const id = crypto.randomUUID();
  const stream = '2026/12/15/marcel-site-' + id + '[9]' + 'a'.repeat(32);
  expect(runtimeSource(stream)).toEqual({ projectId: id, version: '9' });
  expect(runtimeSource(stream.replace('[9]', '[$LATEST]'))).toBeUndefined();
  expect(runtimeSource('unrelated/' + stream)).toBeUndefined();
});

test('a delayed, repeated report preserves the HTTP response and Lambda failure separately', () => {
  const id = crypto.randomUUID();
  const requestId = crypto.randomUUID();
  const timestamp = Date.now();
  const report = { timestamp, message: `REPORT RequestId: ${requestId}\tDuration: 30000.00 ms\tBilled Duration: 30000 ms\tMemory Size: 1024 MB\tMax Memory Used: 133 MB\tStatus: timeout` };
  const response = { timestamp, message: `${new Date().toISOString()}\t${requestId}\tINFO\tGET 200 ${id}` };
  expect(collectInvocations([report, response, report], id)).toMatchObject([{
    requestId, status: 200, invocation: 30000, memory: 133, failure: 'timeout',
  }]);
  expect(collectInvocations([response], crypto.randomUUID())).toEqual([]);
  expect(runtimeQuery.safeParse({ range: '10081' }).success).toBe(false);
  expect(runtimeQuery.safeParse({ cursor: 'invalid' }).success).toBe(false);
});

const project = process.env.TEST_RUNTIME_PROJECT;
test.skipIf(!project)('retained invocation history, filtered metrics and details are owner-scoped', async () => {
  const { rows: [owner] } = await db.$client.query('select user_id from projects where id = $1', [project]);
  const filter = runtimeQuery.parse({ range: '10080' });
  const page = await runtimePage(owner.user_id, project!, filter);
  expect(page.rows.length).toBeGreaterThan(0);
  expect(page.stats!.totals!.total).toBeGreaterThanOrEqual(page.rows.length);
  const { requestId, deploymentId } = page.rows[0];
  const result = await runtimePage(owner.user_id, project!, { ...filter, q: requestId, deployment: deploymentId });
  expect(result.stats!.totals!.total).toBe(1);
  expect((await requestDetails(owner.user_id, project!, requestId))?.requestId).toBe(requestId);
  const stranger = crypto.randomUUID();
  expect((await runtimePage(stranger, project!, filter)).rows).toEqual([]);
  expect(await requestDetails(stranger, project!, requestId)).toBeUndefined();
}, 20000);

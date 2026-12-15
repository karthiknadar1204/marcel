import { expect, test } from 'bun:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '../src/config/db';
import { deployments, requests } from '../src/models';

const deployment = process.env.TEST_RUNTIME_DEPLOYMENT;

test.skipIf(!deployment)('a successful Next.js response also completes the Lambda invocation', async () => {
  const [release] = await db.select().from(deployments).where(and(
    eq(deployments.id, deployment!), eq(deployments.status, 'ready'), eq(deployments.outputDirectory, '.next'),
  ));
  const host = release.previewHost!;
  expect(host).toMatch(/^[a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws$/);

  for (const method of ['GET', 'HEAD']) {
    const response = await fetch('https://' + host + '/', { method, redirect: 'manual', signal: AbortSignal.timeout(32000) });
    const body = await response.arrayBuffer();
    expect(response.status).toBe(200);
    expect(body.byteLength > 0).toBe(method === 'GET');
    const id = response.headers.get('x-marcel-request-id');
    expect(id).toBeTruthy();

    const deadline = Date.now() + 65000;
    let report;
    do {
      await sleep(1500);
      [report] = await db.select().from(requests).where(and(
        eq(requests.projectId, release.projectId), eq(requests.deploymentId, release.id),
        eq(requests.requestId, id!), isNotNull(requests.invocation),
      ));
    } while (!report && Date.now() < deadline);
    expect(report).toMatchObject({ method, path: '/', status: 200, failure: null });
    expect(report.duration).toBeGreaterThan(0);
    expect(report.invocation).toBeLessThan(30000);
  }
}, 200000);

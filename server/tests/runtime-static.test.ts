import { expect, test } from 'bun:test';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../src/config/db';
import { awsConfig, loadBuildStack } from '../src/integrations/aws/build-stack';
import { deleteRuntime, publishRuntime } from '../src/integrations/aws/runtime';
import { storage } from '../src/integrations/aws/storage';
import { collectInvocations } from '../src/services/runtime-events';
import { staticPackage } from '../src/workers/host-site';

test.skipIf(!process.env.TEST_STATIC_RUNTIME)('static Lambda returns request IDs, file timings and safe 404 logs', async () => {
  const project = crypto.randomUUID();
  const deployment = crypto.randomUUID();
  const { Bucket } = await loadBuildStack(process.env.MARCEL_BUILD_STACK!);
  const dir = await mkdtemp(join(tmpdir(), 'marcel-runtime-'));
  const file = join(dir, 'index.html');
  const client = new LambdaClient(awsConfig);
  const signal = AbortSignal.timeout(90000);
  try {
    await writeFile(file, '<h1>Static preview</h1>');
    const archive = await staticPackage([{ path: 'index.html', type: 'text/html', file }], Bucket, deployment, signal);
    const version = await publishRuntime(project, deployment, { ...archive, bucket: Bucket, variables: {} }, signal);
    const traceId = crypto.randomUUID().replaceAll('-', '');
    const parent = '827aa442dd05f416';
    for (const [method, rawPath, status] of [['GET', '/', 200], ['GET', '/missing', 404], ['HEAD', '/', 200], ['POST', '/', 405]] as const) {
      const response = await client.send(new InvokeCommand({
        FunctionName: 'marcel-site-' + project, Qualifier: version, LogType: 'Tail',
        Payload: Buffer.from(JSON.stringify({
          rawPath, rawQueryString: 'token=private', headers: { host: 'example.test', traceparent: '00-' + traceId + '-' + parent + '-01' },
          requestContext: { http: { method } },
        })),
      }));
      expect(response.FunctionError).toBeUndefined();
      const logs = Buffer.from(response.LogResult!, 'base64').toString();
      expect(logs).not.toContain('private');
      const [request] = collectInvocations(logs.split('\n').map(message => ({ message, timestamp: Date.now() })), deployment);
      expect(request.status).toBe(status);
      expect(request.traceId).toBe(traceId);
      expect(request.parent).toBe(parent);
      expect(request.path).toBe(rawPath);
      expect(request.failure).toBeUndefined();
      const payload = Buffer.from(response.Payload!).toString();
      expect(payload).toContain(request.requestId);
      expect(payload).toContain(request.traceId!);
      if (method === 'GET' && status === 200) expect(request.spans?.[0].name).toBe('Read static file');
    }
  } finally {
    await Promise.all([
      deleteRuntime(project),
      storage.send(new DeleteObjectCommand({ Bucket, Key: 'outputs/' + deployment + '/static.zip' })),
      rm(dir, { recursive: true, force: true }),
    ]);
  }
}, 120000);

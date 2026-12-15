import { expect, test } from 'bun:test';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { buildJobs, deployments, projects, projectVariables, user } from '../src/models';
import { previewBucket, storage } from '../src/integrations/aws/storage';
import { previewOrigin } from '../src/config/preview';

const branch = process.env.TEST_BRANCH;
const live = test.skipIf(!branch || process.env.TEST_PRODUCTION !== '1');

live('production changes content at a stable URL, preserves previews and rolls back without rebuilding', async () => {
  const { rows } = await db.$client.query("select current_setting('neon.branch_id') as id");
  expect(rows[0].id).toBe(branch!);
  expect(await db.select().from(buildJobs).limit(1)).toHaveLength(0);
  expect(previewOrigin.hostname).toBe('localhost');
  const Bucket = await previewBucket();
  const owner = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const path = '/api/projects/' + projectId;
  const hosted = !!process.env.MARCEL_HOSTING_STACK;
  const server = hosted ? null : Bun.serve({ hostname: '127.0.0.1', port: Number(previewOrigin.port), fetch: app.fetch, idleTimeout: 30 });
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  try {
    await db.insert(user).values({ id: owner, name: 'Release test', email: owner + '@example.test', workspaceSlug: owner });
    const { headers } = await helpers.login({ userId: owner });
    headers.set('content-type', 'application/json');
    await db.insert(projects).values({
      id: projectId, userId: owner, name: 'release-test', githubAccountId: '1', repositoryId: 26807263,
      repository: 'mdn/beginner-html-site-styled', branch: 'main', root: './', private: false,
    });
    const key = process.env.PROJECT_ENCRYPTION_KEY!;
    for (const target of ['production', 'preview'] as const) {
      await db.insert(projectVariables).values({
        projectId, key: 'CHANNEL', target, encryptedValue: await symmetricEncrypt({ key, data: target }),
      });
    }

    const post = (endpoint: string, body: object) =>
      app.request(path + endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    async function read(endpoint: string) {
      const response = await app.request(path + endpoint, { headers });
      expect(response.status).toBe(200);
      return response.json();
    }
    async function deploy(sha: string, environment: 'preview' | 'production', fail: boolean) {
      const [project] = await db.update(projects).set({
        updatedAt: new Date(), source: {
          branch: 'main', sha, message: 'Static release', author: null, date: null, framework: 'Static HTML',
          packageManager: null, installCommand: null, buildCommand: fail ? 'npm run build' : null, outputDirectory: '.',
        },
      }).where(eq(projects.id, projectId)).returning();
      const response = await post('/deployments', {
        environment, requestId: crypto.randomUUID(), projectUpdatedAt: project.updatedAt.toISOString(), commitSha: sha,
      });
      expect(response.status).toBe(201);
      return (await response.json()).id as string;
    }
    async function run(id: string, success: boolean) {
      const worker = Bun.spawn([process.execPath, 'run', 'worker', '--once'], {
        cwd: import.meta.dir + '/..', env: process.env, stdout: 'inherit', stderr: 'inherit',
      });
      expect(await worker.exited).toBe(success ? 0 : 1);
      const result = await read('/deployments/' + id);
      expect(result.status).toBe(success ? 'ready' : 'failed');
      return result;
    }
    async function html(url: string) {
      if (!server) {
        expect(url.startsWith('https://')).toBe(true);
        for (let attempt = 0; attempt < 80; attempt++) {
          const result = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
          if (result?.ok) return result.text();
          await result?.body?.cancel();
          await Bun.sleep(3000);
        }
        throw new Error('Public address did not become healthy.');
      }
      const response = await fetch(server.url, { headers: { Host: new URL(url).host } });
      expect(response.status).toBe(200);
      return response.text();
    }

    const first = await deploy('02c41ba1e85cadee05aa5d724cfd3d28291d2148', 'production', false);
    const a = await run(first, true);
    const url = a.production.url;
    if (hosted) expect(new URL(url).host.endsWith('.cloudfront.net')).toBe(true);
    expect(a.production.current.id).toBe(first);
    expect(await html(url)).toContain('<html>');

    const second = await deploy('b46fd10fd609a1f66959048f278040285df01bca', 'preview', false);
    const b = await run(second, true);
    expect(b.production.current.id).toBe(first);
    expect(await html(b.previewUrl)).toContain('<html lang="en">');
    const input = { action: 'promote', deploymentId: second, revision: b.production.revision, requestId: crypto.randomUUID() };
    const response = await post('/production', input);
    expect(response.status).toBe(202);
    const promoted = (await response.json()).id;
    expect((await (await post('/production', input)).json()).id).toBe(promoted);
    const [job] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, promoted));
    expect(await symmetricDecrypt({ key, data: job.variables[0].encryptedValue })).toBe('production');
    expect(await html(url)).toContain('<html>');
    const c = await run(promoted, true);
    expect(c.production.current.id).toBe(promoted);
    expect(c.production.url).toBe(url);
    expect(await html(url)).toContain('<html lang="en">');

    const rollback = await post('/production', { action: 'rollback', deploymentId: first, revision: c.production.revision });
    expect(rollback.status).toBe(200);
    expect(await html(url)).toContain('<html>');
    expect((await read('')).production.autoAssign).toBe(false);
    expect(await db.select().from(buildJobs)).toHaveLength(3);
    const failed = await deploy('ce5b1ceef4a83bd7fcb69571a0c8bfbc2e7b4129', 'production', true);
    await run(failed, false);
    expect(await html(url)).toContain('<html>');
    expect(await html(c.previewUrl)).toContain('<html lang="en">');
    expect(await html(b.previewUrl)).toContain('<html lang="en">');
    expect(await html(a.previewUrl)).toContain('<html>');
  } finally {
    server?.stop(true);
    const { headers } = await helpers.login({ userId: owner });
    headers.set('content-type', 'application/json');
    const items = await db.select({ id: deployments.id }).from(deployments).where(eq(deployments.projectId, projectId));
    await app.request(path, { method: 'DELETE', headers });
    for (const { id } of items) {
      await storage.send(new DeleteObjectCommand({ Bucket, Key: 'outputs/' + id + '/1.tgz' }));
      if (hosted) await storage.send(new DeleteObjectCommand({ Bucket, Key: 'outputs/' + id + '/static.zip' }));
    }
    await helpers.deleteUser(owner);
  }
}, 1200000);

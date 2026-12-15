import '../src/config/db';
import { expect, test } from 'bun:test';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { previewBucket, storage } from '../src/integrations/aws/storage';
import type { Execution } from '../src/repositories/build-execution';
import { buildSettings } from '../src/validators/build';
import { cacheKey, cacheTransfers } from '../src/workers/build-cache';
import { archiveBuildInput } from '../src/workers/build-input';

const image = process.env.TEST_BUILDER_IMAGE;
test.skipIf(!image || !process.env.TEST_S3_CACHE)('Node 24 builds a nested workspace, restores an isolated S3 cache and enforces CI', async () => {
  const Bucket = await previewBucket();
  const directory = await mkdtemp(join(tmpdir(), 'marcel-workspace-'));
  const root = join(directory, '1');
  const site = join(root, 'apps/site');
  const job: Execution = {
    projectId: crypto.randomUUID(), repositoryId: 1, githubInstallationId: null, commitSha: '1'.repeat(40),
    deploymentId: crypto.randomUUID(), branch: 'feature', environment: 'preview', variables: [], root: 'apps/site',
    attempts: 1, taskArn: null, buildStartedAt: new Date(), leaseToken: crypto.randomUUID(),
    settings: { ...buildSettings.parse({ node: '24', checks: ['lint'] }), cacheId: crypto.randomUUID(), restoreCache: true },
    installCommand: 'npm install', buildCommand: 'npm run build', outputDirectory: 'dist',
  };
  let Key;
  try {
    await mkdir(site, { recursive: true });
    await mkdir(join(root, 'packages/ui'), { recursive: true });
    await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'root', workspaces: ['apps/*', 'packages/*'] }));
    await writeFile(join(root, 'packages/ui/package.json'), JSON.stringify({ name: 'ui', version: '1.0.0' }));
    await writeFile(join(root, 'packages/ui/index.js'), "module.exports = 'shared'");
    await writeFile(join(site, 'package.json'), JSON.stringify({
      name: 'web', dependencies: { ui: '1.0.0' }, scripts: { lint: 'node lint.js', build: 'node build.js' },
    }));
    await writeFile(join(site, 'lint.js'), "if (process.versions.node.split('.')[0] !== '24') process.exit(1)");
    await writeFile(join(site, 'build.js'), "const fs=require('fs'); fs.mkdirSync('dist'); fs.writeFileSync('dist/index.html', require('ui'));");
    const topLevel = { ...job, root: './' };
    const initial = await cacheKey(topLevel, directory);
    expect(initial).toBeDefined();
    await writeFile(join(root, '.npmrc'), 'audit=false');
    expect(await cacheKey(topLevel, directory)).not.toBe(initial);
    await rm(join(root, '.npmrc'));
    expect(await cacheKey(topLevel, directory)).toBe(initial);
    Key = await cacheKey(job, directory);
    for (const change of [{ branch: 'main' }, { environment: 'production' as const }, { projectId: crypto.randomUUID() },
      { variables: [{ key: 'TEST', encryptedValue: crypto.randomUUID() }] }]) {
      expect(await cacheKey({ ...job, ...change }, directory)).not.toBe(Key);
    }
    const lockfile = join(root, 'package-lock.json');
    await writeFile(lockfile, '{}');
    expect(await cacheKey(job, directory)).not.toBe(Key);
    await rm(lockfile);
    async function build(restoreCache: boolean, expected: number) {
      const work = await mkdtemp(join(directory, 'work-'));
      job.settings!.restoreCache = restoreCache;
      const env = await cacheTransfers(job, directory, Bucket);
      expect(env.some(v => v.name === 'MARCEL_CACHE_RESTORE')).toBe(restoreCache);
      await writeFile(join(work, 'input.tgz'), await archiveBuildInput(job, directory, crypto.randomUUID()));
      const file = join(directory, 'env');
      await writeFile(file, env.map(v => v.name + '=' + v.value).join('\n'), { mode: 0o600 });
      const result = await Bun.$`docker run --rm --read-only --cap-drop ALL --env-file ${file} -v ${work}:/work ${image!}`.quiet().nothrow();
      expect(result.exitCode).toBe(expected);
      if (!expected) expect(await Bun.$`tar -xOzf ${join(work, 'output.tgz')} index.html`.text()).toBe('shared');
      else expect(await Bun.file(join(work, 'output.tgz')).exists()).toBe(false);
      return result.text() + result.stderr.toString();
    }
    expect(await build(false, 0)).toContain('Saved build cache');
    expect(await build(true, 0)).toContain('Restored build cache');
    await writeFile(join(site, 'lint.js'), 'process.exit(1)');
    expect(await build(true, 16)).toContain('Failed during check');
  } finally {
    await rm(directory, { recursive: true, force: true });
    if (Key) await storage.send(new DeleteObjectCommand({ Bucket, Key }));
  }
}, 180000);

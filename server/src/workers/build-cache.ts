import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { storage } from '../integrations/aws/storage';
import type { Execution } from '../repositories/build-execution';

const inputs = ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
  'bun.lock', 'bun.lockb', 'yarn.lock', '.npmrc', '.yarnrc.yml'];

export async function cacheKey(job: Execution, directory: string) {
  const { projectId, repositoryId, root, environment, branch, variables, installCommand, buildCommand, outputDirectory, settings } = job;
  if (!settings || !installCommand) return;
  const base = resolve(directory, String(job.attempts));
  const hash = createHash('sha256').update(JSON.stringify([
    repositoryId, root, environment, branch, installCommand, buildCommand, outputDirectory, settings.node,
    variables.map(v => [v.key, v.encryptedValue]).sort(),
  ]));
  let folder = resolve(base, root);
  if (folder !== base && !folder.startsWith(base + sep)) throw new Error('Invalid build cache root.');
  for (;;) {
    for (const name of inputs) {
      const bytes = await readFile(join(folder, name)).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (bytes) hash.update(name).update(createHash('sha256').update(bytes).digest());
    }
    if (folder === base) break;
    folder = dirname(folder);
  }
  return ['outputs/cache/v1', projectId, settings.cacheId, hash.digest('hex') + '.tgz'].join('/');
}

export async function cacheTransfers(job: Execution, directory: string, Bucket: string) {
  const Key = await cacheKey(job, directory);
  if (!Key) return [];
  const options = { expiresIn: 2400 };
  const save = await getSignedUrl(storage, new PutObjectCommand({ Bucket, Key }), options);
  const transfers = [{ name: 'MARCEL_CACHE_SAVE', value: save }];
  if (job.settings?.restoreCache) {
    const restore = await getSignedUrl(storage, new GetObjectCommand({ Bucket, Key }), options);
    transfers.push({ name: 'MARCEL_CACHE_RESTORE', value: restore });
  }
  return transfers;
}

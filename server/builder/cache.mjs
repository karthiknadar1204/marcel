import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const limit = 192 * 1024 * 1024;
const root = '/work/cache';
const archive = '/work/cache.tgz';

export const cacheEnv = {
  npm_config_cache: root + '/npm',
  npm_config_store_dir: root + '/pnpm',
  BUN_INSTALL_CACHE_DIR: root + '/bun',
  YARN_CACHE_FOLDER: root + '/yarn',
};

async function validateCache() {
  let bytes = 0;
  const pending = [root];
  let entries = 0;
  while (pending.length) {
    const directory = pending.pop();
    if (!(await lstat(directory)).isDirectory()) throw new Error();
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (++entries > 100000) throw new Error();
      const path = join(directory, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile()) bytes += (await lstat(path)).size;
      else throw new Error();
      if (bytes > 512 * 1024 * 1024) throw new Error();
    }
  }
  return bytes;
}

export async function restoreCache(url, framework, run, signal) {
  await mkdir(root);
  if (!url) return;
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]) });
    if (!response.ok || Number(response.headers.get('content-length')) > limit) {
      await response.body?.cancel();
      console.log('Build cache miss');
      return;
    }
    await pipeline(response.body, createWriteStream(archive, { flags: 'wx' }), { signal });
    await run(['tar', '-xzf', archive, '--no-same-owner', '--no-same-permissions'], root);
    await validateCache();
    if (framework && (await readdir(root)).includes('next')) {
      await mkdir(framework, { recursive: true });
      await rename(root + '/next', join(framework, 'cache'));
    }
    console.log('Restored build cache');
  } catch {
    await rm(root, { force: true, recursive: true });
    await mkdir(root);
    console.log('Cache unavailable. Running a clean build.');
  } finally {
    await rm(archive, { force: true });
  }
}

export async function saveCache(url, framework, run, signal) {
  if (!url) return;
  try {
    if (framework && (await readdir(framework)).includes('cache')) {
      await rename(join(framework, 'cache'), root + '/next');
    }
    if (!await validateCache()) return;
    await run(['tar', '-czf', archive, '.'], root);
    const file = await lstat(archive);
    if (!file.isFile() || file.size > limit) return;
    const response = await fetch(url, {
      method: 'PUT', body: createReadStream(archive), duplex: 'half', redirect: 'error',
      headers: { 'content-length': String(file.size) }, signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    });
    if (!response.ok) throw new Error();
    console.log('Saved build cache');
  } catch {
    console.log('Skipped build cache upload');
  }
}

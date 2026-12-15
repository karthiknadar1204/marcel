import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { unpackTar } from 'modern-tar/fs';

export class SourceError extends Error {}

export function projectSourceDirectory(projectId: string) {
  const store = process.env.MARCEL_SOURCE_DIR || join(homedir(), '.marcel', 'sources');
  return join(store, projectId);
}

export function removeCheckout(projectId: string, deploymentId: string) {
  return rm(join(projectSourceDirectory(projectId), deploymentId), { recursive: true, force: true });
}

type Checkout = {
  deploymentId: string;
  attempts: number;
  commitSha: string;
  root: string;
};

export async function removeAbandonedAttempts(job: Checkout, store: string) {
  if (job.attempts <= 1) return;
  const directory = join(store, job.deploymentId);
  const entries = await readdir(directory).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    const attempt = /^(\d+)(?:\.partial)?$/.exec(entry);
    if (attempt && Number(attempt[1]) < job.attempts) {
      await rm(join(directory, entry), { recursive: true, force: true });
    }
  }
}

function limitBytes(megabytes: number) {
  let remaining = megabytes * 1024 * 1024;
  return new Transform({
    transform(chunk, _, done) {
      remaining -= chunk.byteLength;
      if (remaining < 0) return done(new SourceError('The source archive exceeds the size limit.'));
      done(null, chunk);
    },
  });
}

function validPath(name: string) {
  return !/[\\:\x00-\x1f]/.test(name) && name.split('/').every(part =>
    part && part !== '.' && part !== '..' && part.toLowerCase() !== '.git',
  );
}

async function extract(archive: ReadableStream<Uint8Array>, destination: string, commit: string, signal: AbortSignal) {
  let prefix: string | undefined;
  let files = 0;
  const entries = new Set<string>();
  const unpack = unpackTar(destination, {
    strict: true, maxDepth: 64, dmode: 0o700,
    filter(header) {
      if (header.pax?.comment !== commit) throw new SourceError('The downloaded source does not match the selected commit.');
      if (header.type !== 'file' && header.type !== 'directory') {
        throw new SourceError('Source archives with links or special files are unsupported.');
      }
      const name = header.name.replace(/\/$/, '');
      if (!validPath(name)) throw new SourceError('The source archive contains an invalid path.');
      prefix ??= name.split('/')[0];
      if (name === prefix && header.type === 'directory') return false;
      if (!name.startsWith(prefix + '/') || entries.has(name)) throw new SourceError('Invalid source archive layout.');
      entries.add(name);
      if (entries.size > 25000) throw new SourceError('The source archive exceeds 25,000 entries.');
      if (header.type === 'file') files++;
      return true;
    },
    map(header) {
      const mode = header.type === 'directory' || ((header.mode ?? 0) & 0o111) ? 0o700 : 0o600;
      return { ...header, name: header.name.slice(header.name.indexOf('/') + 1), mode };
    },
  });
  await pipeline(archive, limitBytes(128), createGunzip(), limitBytes(512), unpack, { signal });
  if (!files) throw new SourceError('The selected commit contains no files.');
  return files;
}

export async function prepareSource(archive: ReadableStream<Uint8Array>, job: Checkout, store: string, signal: AbortSignal) {
  if (job.root !== './' && !validPath(job.root)) throw new SourceError('Invalid project root directory.');
  const directory = join(store, job.deploymentId, String(job.attempts));
  const staging = directory + '.partial';
  await mkdir(join(store, job.deploymentId), { recursive: true, mode: 0o700 });
  await mkdir(staging, { mode: 0o700 });
  try {
    const files = await extract(archive, staging, job.commitSha, signal);
    const root = await stat(join(staging, job.root)).catch(() => null);
    if (!root?.isDirectory()) throw new SourceError('The project root directory is missing from the selected commit.');
    signal.throwIfAborted();
    await rename(staging, directory);
    return { directory, buildDirectory: join(directory, job.root), files };
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}

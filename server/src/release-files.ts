import { getMimeType } from 'hono/utils/mime';
import { unpackTar } from 'modern-tar/fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import type { BuildArtifact } from './config/schema';

export class PublicationError extends Error {}

const maxBytes = 256 * 1024 * 1024;
const staticFile = /\.(?:html?|css|m?js|json|webmanifest|wasm|xml|txt|pdf|csv|svg|png|apng|jpe?g|gif|ico|webp|avif|bmp|webm|mp[34]|wav|ogg|woff2?|ttf|eot|otf)$/i;

export function assetType(path: string) {
  if (!staticFile.test(path) || /[\\:\x00-\x1f\x7f]/.test(path)) return;
  if (path.split('/').some(part => !part || part.startsWith('.') || part === 'node_modules')) return;
  if (/(^|\/)(package(-lock)?|tsconfig|composer|vercel|firebase|credentials)\.json$/i.test(path)) return;
  return getMimeType(path);
}

export async function extractRelease(input: NodeJS.ReadableStream, artifact: BuildArtifact, directory: string, signal: AbortSignal) {
  const hash = createHash('sha256');
  let compressed = 0;
  let expanded = 0;
  const digest = new Transform({
    transform(chunk, _, done) {
      compressed += chunk.length;
      if (compressed > artifact.size || compressed > maxBytes) return done(new PublicationError('Invalid build archive size.'));
      hash.update(chunk);
      done(null, chunk);
    },
  });
  const limit = new Transform({
    transform(chunk, _, done) {
      expanded += chunk.length;
      if (expanded > maxBytes + 32 * 1024 * 1024) return done(new PublicationError('The expanded build is too large.'));
      done(null, chunk);
    },
  });
  const paths = new Set<string>();
  const files: { path: string; type: string; file: string }[] = [];
  let bytes = 0;
  const unpack = unpackTar(directory, {
    strict: true,
    filter({ name, type, size }) {
      bytes += size;
      if (paths.size >= 25000 || bytes > maxBytes) throw new PublicationError('Build output exceeds the publishing limit.');
      if (type !== 'file' || paths.has(name) || Buffer.byteLength(name) > 950 ||
          /[\\:\x00-\x1f\x7f]/.test(name) || name.split('/').some(part => !part || part === '..' || part === '.')) {
        throw new PublicationError('Invalid file in the build output.');
      }
      paths.add(name);
      const mime = assetType(name);
      if (!mime || (name === 'index.html' && !size)) return false;
      files.push({ path: name, type: mime, file: join(directory, String(files.length)) });
      return true;
    },
    map: header => ({ ...header, mode: 0o600, name: String(files.length - 1) }),
  });
  await pipeline(input, digest, createGunzip(), limit, unpack, { signal });
  if (compressed !== artifact.size || hash.digest('base64') !== artifact.sha256) {
    throw new PublicationError('The build archive failed checksum verification.');
  }
  if (!files.some(file => file.path === 'index.html')) {
    throw new PublicationError('The output directory needs a non-empty index.html for a static preview.');
  }
  return files;
}

import { expect, test } from 'bun:test';
import { packTar, type TarHeader } from 'modern-tar';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import app from '../src/app';
import { extractRelease } from '../src/services/release-files';
import { previewHost, previewUrl } from '../src/config/preview';

const index = { name: 'index.html', size: 4 };

async function extract(headers: TarHeader[], corrupt: boolean) {
  const dir = await mkdtemp(join(tmpdir(), 'marcel-publication-'));
  try {
    const tar = await packTar(headers.map(header => ({ header, body: header.size ? 'site' : null })));
    const body = Bun.gzipSync(tar.slice());
    const sha256 = createHash('sha256').update(body).digest('base64');
    const files = await extractRelease(Readable.from([body]), {
      key: 'output.tgz', size: body.length, sha256: corrupt ? 'bad' : sha256,
    }, dir, new AbortController().signal);
    for (const { file } of files) expect(await readFile(file, 'utf8')).toBe('site');
    return files.map(({ path }) => path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('only public static files become preview assets', async () => {
  const names = ['index.html', 'assets/app.js', 'nested/page.css', '.config/keys.json', '.env', 'package.json', 'app.js.map', 'key.pem'];
  expect(await extract(names.map(name => ({ name, size: 4 })), false)).toEqual(names.slice(0, 3));
});

test('rejects bad checksums, missing entry points, duplicate paths, unsafe files and links', async () => {
  await expect(extract([index], true)).rejects.toThrow('checksum');
  await expect(extract([{ ...index, name: 'nested/index.html' }], false)).rejects.toThrow('index.html');
  for (const header of [
    index, { ...index, name: '../index.html' }, { ...index, name: '/index.html' },
    { name: 'link', size: 0, type: 'symlink', linkname: 'index.html' },
    { name: 'hard', size: 0, type: 'link', linkname: 'index.html' },
  ] satisfies TarHeader[]) {
    await expect(extract([index, header], false)).rejects.toThrow();
  }
});

test('preview hostnames are distinct, DNS-safe and stable for a deployment', () => {
  const id = crypto.randomUUID();
  const host = previewHost('My demo!'.repeat(20), id);
  expect(host.split('.')[0]).toMatch(/^[a-z0-9-]{1,63}$/);
  expect(host).toContain(id);
  expect(host).not.toBe(previewHost('My demo!'.repeat(20), crypto.randomUUID()));
});

test('preview hosts cannot access Marcel endpoints, credentials or non-static paths', async () => {
  const origin = previewUrl(previewHost('demo', crypto.randomUUID()));
  for (const path of ['/api/projects', '/api/auth/get-session', '/.env', '/%2e%2e%2findex.html', '/private.pem', '/%zz']) {
    expect((await app.request(origin + path)).status).toBe(404);
  }
  expect((await app.request(origin, { method: 'POST' })).status).toBe(405);
});

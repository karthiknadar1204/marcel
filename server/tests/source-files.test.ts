import { afterAll, expect, test } from 'bun:test';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packTar, type TarHeader } from 'modern-tar';
import { prepareSource } from '../src/source-files';

const store = await mkdtemp(join(tmpdir(), 'marcel-files-'));
const sha = 'a'.repeat(40);
const signal = new AbortController().signal;
const file = { name: 'repo/web/index.html', size: 4, mode: 0o755, pax: { comment: sha } };
const job = { deploymentId: crypto.randomUUID(), attempts: 1, root: 'web', commitSha: sha };

afterAll(() => rm(store, { recursive: true, force: true }));

async function archive(headers: TarHeader[]) {
  const tar = await packTar(headers.map(header => ({ header, body: header.size ? 'site' : null })));
  return new Blob([Bun.gzipSync(tar.slice())]).stream();
}

test('extracts the entire repository and resolves the nested build directory', async () => {
  const source = await archive([file, { ...file, name: 'repo/bun.lock' }]);
  const prepared = await prepareSource(source, job, store, signal);
  expect(prepared.files).toBe(2);
  expect(await readFile(join(prepared.directory, 'bun.lock'), 'utf8')).toBe('site');
  const html = join(prepared.buildDirectory, 'index.html');
  expect(await readFile(html, 'utf8')).toBe('site');
  expect((await stat(html)).mode & 0o777).toBe(0o700);
});

test('rejects the wrong commit, missing roots and unsafe archive entries without retaining partial files', async () => {
  const attempt = { ...job, deploymentId: crypto.randomUUID() };
  for (const header of [
    { ...file, pax: { comment: 'b'.repeat(40) } },
    { ...file, name: 'repo/other/index.html' },
    { ...file, name: 'repo/../outside' },
    { ...file, name: '/web/index.html' },
    { ...file, type: 'symlink', linkname: '../other', size: 0 },
    { ...file, type: 'link', linkname: 'repo/file', size: 0 },
  ] satisfies TarHeader[]) {
    const source = await archive([{ ...file, name: 'repo/README' }, header]);
    await expect(prepareSource(source, attempt, store, signal)).rejects.toThrow();
    expect(await readdir(join(store, attempt.deploymentId))).toEqual([]);
  }
});

test('a broken download cannot leave a usable checkout', async () => {
  const attempt = { ...job, deploymentId: crypto.randomUUID() };
  const source = new Blob(['incomplete']).stream();
  await expect(prepareSource(source, attempt, store, signal)).rejects.toThrow();
  expect(await readdir(join(store, attempt.deploymentId))).toEqual([]);
});

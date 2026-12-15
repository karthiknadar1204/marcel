import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { archiveBuildInput } from '../src/workers/build-input';

const image = process.env.TEST_BUILDER_IMAGE;
test.skipIf(!image || !process.env.TEST_NEXT_BUILD)('packages a standalone Next server with client assets in Docker', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'marcel-next-'));
  const work = join(dir, 'work');
  const root = join(dir, '1');
  try {
    await mkdir(work);
    await mkdir(join(root, 'pages'), { recursive: true });
    await mkdir(join(root, 'public'));
    await writeFile(join(root, 'package.json'), JSON.stringify({
      scripts: { build: 'next build' }, dependencies: { next: '16.5.1', react: '19.3.1', 'react-dom': '19.3.1' },
    }));
    await writeFile(join(root, 'pages/index.js'), 'export default function Home(){return <p>Next</p>}');
    await writeFile(join(root, 'public/test.txt'), 'asset');
    const archive = await archiveBuildInput({
      attempts: 1, root: './', variables: [], installCommand: 'npm install', buildCommand: 'npm run build', outputDirectory: '.next',
    }, dir, crypto.randomUUID());
    await writeFile(join(work, 'input.tgz'), archive);
    await Bun.$`docker run --rm --read-only --cap-drop ALL --memory=2g --cpus=1 -v ${work}:/work ${image!}`;
    const listing = await Bun.$`unzip -Z1 ${join(work, 'output.zip')}`.text();
    for (const entry of ['marcel.mjs', 'server.js', '.next/static/', 'public/test.txt', 'node_modules/next/']) {
      expect(listing).toContain(entry);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 240000);

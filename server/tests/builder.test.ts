import { expect, test } from 'bun:test';
import { symmetricEncrypt } from 'better-auth/crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { archiveBuildInput } from '../src/workers/build-input';

const image = process.env.TEST_BUILDER_IMAGE;
const docker = test.skipIf(!image);
const source = `
const fs = require('node:fs');
if (process.getuid() === 0 || process.env.DATABASE_URL || process.env.AWS_ACCESS_KEY_ID ||
    process.env.MARCEL_INPUT || process.env.MARCEL_OUTPUT || fs.existsSync('/var/run/docker.sock')) process.exit(1);
if (process.env.TEST_VALUE !== 'only-this-build') process.exit(2);
console.log(process.env.TEST_VALUE);
fs.mkdirSync('dist');
fs.writeFileSync('dist/index.html', 'Built');
fs.writeFileSync('dist/.env.local', 'private');
`;

async function execute(script: string, code: number) {
  const dir = await mkdtemp(join(tmpdir(), 'marcel-image-'));
  try {
    const root = join(dir, '1/site');
    const work = join(dir, 'work');
    await mkdir(root, { recursive: true });
    await mkdir(work);
    await writeFile(join(root, 'package.json'), JSON.stringify({ scripts: { build: 'node build.cjs' } }));
    await writeFile(join(root, 'build.cjs'), script);
    const key = crypto.randomUUID();
    const encryptedValue = await symmetricEncrypt({ key, data: 'only-this-build' });
    const archive = await archiveBuildInput({
      attempts: 1, root: 'site', variables: [{ key: 'TEST_VALUE', encryptedValue }],
      installCommand: 'npm install', buildCommand: 'npm run build', outputDirectory: 'dist',
    }, dir, key);
    await writeFile(join(work, 'input.tgz'), archive);
    const result = await Bun.$`docker run --rm --network none --read-only --cap-drop ALL --memory=512m --cpus=1 -v ${work}:/work ${image!}`.quiet().nothrow();
    expect(result.exitCode).toBe(code);
    expect(result.text()).not.toContain('only-this-build');
    const output = join(work, 'output.tgz');
    if (code) {
      expect(await Bun.file(output).exists()).toBe(false);
      return;
    }
    expect((await Bun.$`tar -tzf ${output}`.text()).trim()).toBe('index.html');
    expect(await Bun.$`tar -xOzf ${output} index.html`.text()).toBe('Built');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

docker('builds as a non-root user with an isolated environment', () => execute(source, 0), 30000);
docker('distinguishes failed builds from missing build output', () => execute('process.exit(1)', 12), 30000);
docker('rejects symlinks in build artifacts', () => execute(source + "fs.symlinkSync('/etc/passwd', 'dist/link')", 13), 30000);

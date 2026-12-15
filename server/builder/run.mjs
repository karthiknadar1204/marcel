import { cacheEnv, restoreCache, saveCache } from './cache.mjs';
import { installRoot, stages } from './workspace.mjs';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, cp, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

const minutes = Number(process.env.MARCEL_BUILD_MINUTES ?? 10);
if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) process.exit(10);
const deadline = AbortSignal.timeout(minutes * 60_000);
const workspace = '/work';
const outputLimit = 256 * 1024 * 1024;
const env = { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: workspace, TMPDIR: '/work/tmp', CI: '1', NEXT_TELEMETRY_DISABLED: '1' };
let phase = 'source';
let logBytes = 128 * 1024;

function log(chunk) {
  if (logBytes <= 0) return;
  process.stdout.write(chunk.subarray(0, logBytes));
  logBytes -= chunk.length;
}

function run(args, cwd, environment) {
  return new Promise((accept, reject) => {
    deadline.throwIfAborted();
    const child = spawn(args[0], args.slice(1), {
      cwd, env: environment, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stop = () => {
      if (!child.pid) return;
      try { process.kill(-child.pid, 'SIGKILL'); } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    };
    deadline.addEventListener('abort', stop, { once: true });
    child.stdout.on('data', log);
    child.stderr.on('data', log);
    child.on('error', reject);
    child.on('exit', stop);
    child.on('close', code => {
      deadline.removeEventListener('abort', stop);
      if (code === 0) accept();
      else reject(new Error('Command failed'));
    });
  });
}

async function directory(base, selected) {
  const path = resolve(base, selected);
  if (path !== base && !path.startsWith(base + sep)) throw new Error();
  if (await realpath(path) !== path || !(await lstat(path)).isDirectory()) throw new Error();
  return path;
}

async function collect(root, standalone) {
  const files = [];
  const pending = ['.'];
  let size = 0;
  let entries = 0;
  while (pending.length) {
    const folder = pending.pop();
    for (const item of await readdir(join(root, folder), { withFileTypes: true })) {
      if (++entries > 25000) throw new Error();
      const name = join(folder, item.name);
      if (['.git', '.npmrc', '.yarnrc'].includes(item.name) || (!standalone && item.name === 'node_modules') ||
          /^\.env($|\.)/.test(item.name) || name === 'cache' && root.endsWith('/.next')) continue;
      if (/[\\:\x00-\x1f]/.test(item.name)) throw new Error();
      if (item.isDirectory()) {
        pending.push(name);
        continue;
      }
      const file = await lstat(join(root, name));
      size += file.size;
      if (!file.isFile() || (!standalone && file.nlink !== 1) || size > outputLimit) throw new Error();
      files.push(name);
    }
  }
  if (!files.length) throw new Error();
  return files;
}

async function packageNext(cwd, next) {
  const root = await directory(next, 'standalone');
  const entry = (await readdir(root)).includes('server.js') ? '.' : cwd.split('/').slice(3).join('/');
  const app = await directory(root, entry);
  await directory(app, '.next');
  if (!(await lstat(join(app, 'server.js'))).isFile()) throw new Error();
  await cp(await directory(next, 'static'), join(app, '.next/static'), { recursive: true });
  if ((await readdir(cwd)).includes('public')) {
    await cp(await directory(cwd, 'public'), join(app, 'public'), { recursive: true });
  }
  await copyFile('/opt/marcel/runtime.mjs', join(root, 'marcel.mjs'));
  await writeFile(join(root, 'marcel-entry.json'), JSON.stringify(join(entry, 'server.js')), { flag: 'wx' });
  for (const name of ['observe.mjs', 'tracing.cjs']) await copyFile('/opt/marcel/' + name, join(root, name));
  const files = await collect(root, true);
  await writeFile('files', files.map(file => './' + file).join('\n') + '\n', { flag: 'wx' });
  await run(['sh', '-c', 'zip -1 -X -q /work/output.zip -@ < /work/files'], root, env);
  return files;
}

async function packageStatic(root) {
  const files = await collect(root, false);
  await writeFile('files', files.join('\0') + '\0', { flag: 'wx' });
  await run(['tar', '-czf', '/work/output.tgz', '--no-recursion', '--null', '-T', '/work/files'], root, env);
  return files;
}

async function build() {
  await mkdir('/work/tmp');
  const restore = process.env.MARCEL_CACHE_RESTORE;
  const save = process.env.MARCEL_CACHE_SAVE;
  delete process.env.MARCEL_CACHE_SAVE;
  delete process.env.MARCEL_CACHE_RESTORE;
  const input = process.env.MARCEL_INPUT;
  const output = process.env.MARCEL_OUTPUT;
  delete process.env.MARCEL_INPUT;
  delete process.env.MARCEL_OUTPUT;
  if (input) {
    const response = await fetch(input, { redirect: 'error', signal: deadline });
    if (!response.ok) throw new Error();
    await pipeline(response.body, createWriteStream('input.tgz', { flags: 'wx' }), { signal: deadline });
  }
  await run(['tar', '-xzf', 'input.tgz', '--no-same-owner', '--no-same-permissions'], workspace, env);
  const settings = JSON.parse(await readFile('build.json', 'utf8'));
  await rm('input.tgz');
  await rm('build.json');
  const { attempt, root, outputDirectory, variables } = settings;
  if (!Number.isSafeInteger(attempt) || attempt < 1) throw new Error();
  const base = join(workspace, String(attempt));
  const cwd = await directory(base, root);
  if (settings.settings?.node === '24') env.PATH = '/opt/node24/bin:' + env.PATH;
  Object.assign(env, cacheEnv);
  const next = outputDirectory === '.next';
  if (next) env.NEXT_PRIVATE_STANDALONE = 'true';
  if (Object.keys(variables).length) logBytes = 0;
  const framework = next ? join(cwd, '.next') : null;
  const archiveCommand = (args, dir) => run(args, dir, env);
  await restoreCache(restore, framework, archiveCommand, deadline);
  for (const [stage, command] of stages(settings)) {
    phase = stage;
    if (!/^(?:npm ci|(?:npm|bun|pnpm|yarn) (?:install|run [a-zA-Z0-9:_-]+))(?: --[a-zA-Z0-9-]+(?:=[\w.-]+)?)*$/.test(command)) throw new Error();
    console.log('Starting ' + stage + ' · ' + command.split(' --')[0]);
    await run(command.split(' '), stage === 'install' ? await installRoot(base, cwd) : cwd, { ...variables, ...env });
    if (stage === 'check') console.log('Passed ' + command);
  }
  phase = 'output';
  if (!outputDirectory) throw new Error();
  const rootDir = await directory(cwd, outputDirectory);
  const files = next ? await packageNext(cwd, rootDir) : await packageStatic(rootDir);
  const archive = next ? 'output.zip' : 'output.tgz';
  const { size } = await lstat(archive);
  if (size > outputLimit) throw new Error();
  if (output) {
    phase = 'upload';
    const response = await fetch(output, {
      method: 'PUT', body: createReadStream(archive), duplex: 'half', redirect: 'error', signal: deadline,
      headers: { 'content-length': String(size), 'if-none-match': '*' },
    });
    if (!response.ok) throw new Error();
  }
  await saveCache(save, framework, archiveCommand, deadline);
  console.log('Packaged ' + files.length + ' files (' + size + ' bytes)');
}

const codes = { source: 10, install: 11, build: 12, output: 13, upload: 14, check: 16 };
const timer = setTimeout(() => process.exit(15), minutes * 60_000 + 5000);
try {
  await build();
  clearTimeout(timer);
} catch {
  console.error('Failed during ' + phase);
  process.exit(deadline.aborted ? 15 : codes[phase]);
}

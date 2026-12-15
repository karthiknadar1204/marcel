import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const lockfiles = ['package-lock.json', 'npm-shrinkwrap.json', 'bun.lock', 'bun.lockb', 'pnpm-lock.yaml', 'yarn.lock'];

export async function installRoot(base, cwd) {
  let folder = cwd;
  while (folder !== base) {
    const files = await readdir(folder);
    if (lockfiles.some(name => files.includes(name))) return folder;
    folder = dirname(folder);
    const parent = await readdir(folder);
    if (parent.includes('pnpm-workspace.yaml')) return folder;
    if (parent.includes('package.json')) {
      const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'));
      if (manifest.workspaces) return folder;
    }
  }
  return cwd;
}

export function stages(settings) {
  const { installCommand, buildCommand } = settings;
  const manager = (buildCommand || installCommand || 'npm').split(' ')[0];
  const checks = (settings.settings?.checks ?? []).map(script => ['check', manager + ' run ' + script]);
  return [['install', installCommand], ...checks, ['build', buildCommand]].filter(([, command]) => command);
}

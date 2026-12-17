import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CliError } from '../output/index.js';
import { git } from './git.js';
import { apiOrigin } from './origin.js';

const link = z.object({ projectId: z.uuid(), workspace: z.string(), repository: z.string(), root: z.string(), origin: z.string() });

function directory() {
  const path = join(git('rev-parse', '--show-toplevel'), '.marcel');
  if (existsSync(path) && !lstatSync(path).isDirectory()) throw new CliError('UNSAFE_LINK', 'Use a regular .marcel directory.');
  if (git('ls-files', '--', ':(top).marcel/project.json')) {
    throw new CliError('TRACKED_LINK', 'Remove .marcel/project.json from Git and relink this checkout.');
  }
  return path;
}

export function readLink() {
  const file = join(directory(), 'project.json');
  if (!existsSync(file)) throw new CliError('UNLINKED', 'Run marcel link or pass --project <id>.');
  if (!lstatSync(file).isFile()) throw new CliError('UNSAFE_LINK', 'Invalid .marcel/project.json.');
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new CliError('INVALID_LINK', 'Could not read .marcel/project.json. Run marcel link again.');
  }
  const result = link.safeParse(data);
  if (!result.success || result.data.origin !== apiOrigin()) throw new CliError('INVALID_LINK', 'Run marcel link for this API origin.');
  return result.data;
}

export function projectId(explicit: string | undefined) {
  if (explicit === undefined) return readLink().projectId;
  if (!z.uuid().safeParse(explicit).success) throw new CliError('INVALID_PROJECT', 'Use a valid project ID.');
  return explicit;
}

export function saveLink(value: z.infer<typeof link>) {
  const dir = directory();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const exclude = git('rev-parse', '--git-path', 'info/exclude');
  if (!existsSync(exclude) || !readFileSync(exclude, 'utf8').split(/\r?\n/).includes('/.marcel/')) {
    appendFileSync(exclude, '\n/.marcel/\n');
  }
  const tmp = join(dir, randomUUID());
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(tmp, join(dir, 'project.json'));
}

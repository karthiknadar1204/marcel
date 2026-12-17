import { execFileSync } from 'node:child_process';
import { CliError } from '../output/index.js';

export function git(...args: string[]) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10_000 }).trim();
  } catch {
    throw new CliError('GIT_ERROR', 'Run this command inside a Git repository with a commit and a GitHub origin.');
  }
}

export function repositoryName(remote: string) {
  const match = /^(?:https:\/\/github\.com\/|(?:ssh:\/\/)?git@github\.com(?:-[\w-]+)?[:/])([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(remote);
  if (!match?.[1]) throw new CliError('INVALID_REMOTE', 'Set origin to a GitHub repository or pass --repo owner/repository.');
  return match[1];
}

export function revision() {
  const branch = git('branch', '--show-current');
  if (!branch) throw new CliError('DETACHED_HEAD', 'Check out a branch before deploying.');
  return { branch, sha: git('rev-parse', 'HEAD') };
}

export function cleanRevision() {
  if (git('status', '--porcelain', '--untracked-files=normal')) {
    throw new CliError('DIRTY_TREE', 'Commit and push your changes before deploying. Marcel builds the GitHub commit.');
  }
  return revision();
}

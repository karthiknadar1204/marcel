import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cleanRevision, repositoryName } from '../dist/config/git.js';
import { readLink, saveLink } from '../dist/config/project.js';
import { apiOrigin } from '../dist/config/origin.js';

test('detects GitHub HTTPS, SSH, and named SSH hosts', () => {
  for (const remote of ['git@github.com-personal:owner/blog.git', 'https://github.com/owner/blog', 'ssh://git@github.com/owner/blog.git']) {
    assert.equal(repositoryName(remote), 'owner/blog');
  }
  assert.throws(() => repositoryName('https://example.org/owner/blog.git'));
});

test('linking is local and repeatable and detects uncommitted changes', () => {
  const previous = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'marcel-cli-'));
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  try {
    process.chdir(dir);
    git('init', '-q', '-b', 'main');
    git('-c', 'user.name=test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'Initial');
    const value = { workspace: 'test', projectId: crypto.randomUUID(), repository: 'owner/blog', root: './', origin: apiOrigin() };
    saveLink(value);
    saveLink(value);
    assert.deepEqual(readLink(), value);
    assert.equal(git('status', '--porcelain'), '');
    assert.deepEqual(cleanRevision(), { branch: 'main', sha: git('rev-parse', 'HEAD') });
    writeFileSync('post.mdx', '# Draft');
    assert.throws(cleanRevision, error => error.code === 'DIRTY_TREE');
    git('add', '-f', '.marcel/project.json');
    assert.throws(readLink, error => error.code === 'TRACKED_LINK');
    git('reset', '--quiet', 'HEAD', '--', '.marcel/project.json');
    git('checkout', '--detach', '-q');
    rmSync('post.mdx');
    assert.throws(cleanRevision, error => error.code === 'DETACHED_HEAD');
  } finally {
    process.chdir(previous);
    rmSync(dir, { recursive: true, force: true });
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function run(args, env) {
  return spawnSync(process.execPath, ['dist/index.js', ...args], {
    encoding: 'utf8', env: { ...process.env, ...env }, timeout: 10_000,
  });
}

test('help and version work offline', () => {
  assert.match(run(['--help'], {}).stdout, /login/);
  assert.equal(run(['--version'], {}).status, 0);
});

test('a blank automation token cannot fall back to a saved profile', () => {
  const result = run(['whoami', '--json'], { MARCEL_TOKEN: '' });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).error.code, 'EMPTY_TOKEN');
});

test('credentials cannot travel to a remote plaintext origin', () => {
  const result = run(['whoami', '--json'], { MARCEL_TOKEN: 'private-value', MARCEL_API_ORIGIN: 'http://example.org' });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).error.code, 'INVALID_ORIGIN');
  assert.doesNotMatch(result.stdout + result.stderr, /private-value/);
});

test('usage errors are structured and fail without waiting for input', () => {
  const result = run(['tokens', 'create', 'ci', '--json'], {});
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).error.code, 'USAGE');
});

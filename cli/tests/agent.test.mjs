import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function run(args, expected, token) {
  const result = spawnSync(process.execPath, ['dist/index.js', ...args], {
    encoding: 'utf8', timeout: 5000, env: { ...process.env, MARCEL_TOKEN: token, MARCEL_API_ORIGIN: 'http://127.0.0.1:1' },
  });
  assert.equal(result.status, expected, args.join(' '));
  assert.equal(result.stderr, '');
  if (token) assert.ok(!result.stdout.includes(token));
  assert.equal(result.stdout.trim().split('\n').length, 1);
  const value = JSON.parse(result.stdout);
  if (expected) {
    assert.equal(value.error.exitCode, expected);
    assert.ok(value.error.hint && value.error.message);
    assert.equal(value.error.retryable, expected === 5);
  }
  return value;
}

test('offline discovery includes nested commands, aliases, required options and global output modes', () => {
  const all = run(['schema'], 0, '');
  assert.equal(all.schemaVersion, 1);
  assert.ok(all.globalOptions.some(o => o.name === '--jsonl'));
  const catalog = new Map(all.commands.map(command => [command.path, command]));
  assert.equal(catalog.size, all.commands.length);
  assert.equal(catalog.get('traces inspect').arguments[0].required, true);
  assert.ok(catalog.get('traces inspect').options.some(o => o.name === '--project'));
  assert.ok(catalog.get('tokens create').options.find(o => o.name === '--project').required);
  assert.ok(catalog.get('deploy').options.find(o => o.name === '--no-wait').negated);
  assert.deepEqual(run(['schema', 'env', 'rm'], 0, '').commands, [catalog.get('env remove')]);
  assert.deepEqual(run(['schema', 'analytics goals', '--json'], 0, '').commands, [catalog.get('analytics goals')]);
  assert.ok(run(['schema', 'analytics'], 0, '').commands.every(c => c.path.startsWith('analytics')));
  assert.equal(run(['--version', '--json'], 0, '').version, all.version);
  assert.match(run(['deploy', '--help', '--json'], 0, '').help, /--request-id/);
});

test('errors have stable exit codes, recovery hints and no credential echoes', () => {
  const token = 'mcl_' + 'a'.repeat(43);
  assert.equal(run(['schema', 'missing'], 2, '').error.code, 'USAGE');
  assert.equal(run(['whoami', '--json', '--jsonl'], 2, '').error.code, 'USAGE');
  assert.equal(run(['--' + token, '--jsonl'], 2, token).type, 'error');
  assert.equal(run(['whoami', '--json'], 3, '').error.code, 'EMPTY_TOKEN');
  for (const command of ['login', 'logout', 'switch']) {
    assert.equal(run([command, '--json'], 4, token).error.code, 'TOKEN_OVERRIDE');
  }
  assert.equal(run(['doctor', '--json'], 5, token).error.code, 'CONNECTION_FAILED');
});

test('bounded list commands reject malformed sizes before connecting', () => {
  for (const args of [['deployments'], ['production'], ['projects'], ['tokens', 'list'], ['env', 'ls'], ['domains', 'ls']]) {
    assert.equal(run([...args, '--limit', '101', '--json'], 2, '').error.code, 'INVALID_LIMIT');
  }
  assert.equal(run(['deployments', '--page', '0', '--json'], 2, '').error.code, 'USAGE');
});

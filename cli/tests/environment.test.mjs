import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseVariables } from '../dist/config/environment.js';

test('dotenv imports preserve quoted, multiline, empty and literal values', () => {
  const input = [
    '# comment', 'export URL="https://example.com?a=b#c" # comment', 'EMPTY=', "MULTI='one  ", "two'",
    'USER_TEXT=$HOME', 'INLINE=secret=abc # comment', 'COMMAND=$(echo no)', 'ESCAPED="a\\nb"',
  ].join('\r\n');
  assert.deepEqual(Object.fromEntries(parseVariables(input).map(row => [row.key, row.value])), {
    URL: 'https://example.com?a=b#c', EMPTY: '', MULTI: 'one  \ntwo', USER_TEXT: '$HOME', INLINE: 'secret=abc',
    COMMAND: '$(echo no)', ESCAPED: 'a\nb',
  });
});

test('dotenv imports reject malformed and duplicate entries without echoing values', () => {
  for (const input of ['BAD-NAME=private', 'A=private\nA=private', 'A="private', 'A=\u0000private', 'A="one"private', 'private']) {
    assert.throws(() => parseVariables(input), error => !error.message.includes('private'));
  }
});

const project = process.env.MARCEL_TEST_ENV_PROJECT;
test('installed commands isolate targets, preserve unrelated variables and never print values', { skip: !project }, () => {
  const key = 'CLI_TEST_' + crypto.randomUUID().replaceAll('-', '');
  const secret = crypto.randomUUID();
  const dir = mkdtempSync(join(tmpdir(), 'marcel-env-'));
  const file = join(dir, '.env');
  writeFileSync(file, key + '="' + secret + '"\n', { mode: 0o600 });
  function run(args, input, expected) {
    const result = spawnSync(process.execPath, ['dist/index.js', 'env', ...args, '--project', project, '--json'], {
      input, timeout: 30_000, encoding: 'utf8',
      env: process.env.MARCEL_TEST_PROJECT_TOKEN
        ? { ...process.env, MARCEL_TOKEN: process.env.MARCEL_TEST_PROJECT_TOKEN } : process.env,
    });
    assert.ok(!(result.stdout + result.stderr).includes(secret));
    assert.equal(result.status, expected, args[0]);
    return JSON.parse(result.stdout);
  }
  const list = () => run(['list'], '', 0).variables;
  const before = list();
  try {
    assert.equal(run(['import', file, 'both', '--dry-run'], '', 0).dryRun, true);
    assert.deepEqual(list(), before);
    assert.equal(run(['import', file, 'both'], '', 1).error.code, 'CONFIRMATION_REQUIRED');
    assert.equal(run(['import', file, 'both', '-y'], '', 0).changes[0].action, 'add');
    assert.equal(run(['add', key, 'preview', '-y'], secret, 1).error.code, 'HTTP_409');
    assert.equal(run(['set', key, '--env', 'preview', '-y'], secret + '\n', 0).changes[0].action, 'update');
    assert.deepEqual(list().filter(item => item.key === key).map(item => item.target).sort(), ['preview', 'production']);
    assert.equal(run(['import', '-', 'preview', '--force', '-y'], key + '=' + secret, 0).changes[0].action, 'update');
    run(['rm', key, 'preview', '-y'], '', 0);
    assert.deepEqual(list().filter(item => item.key === key), [{ key, target: 'production' }]);
    run(['remove', key, 'production', '-y'], '', 0);
    assert.deepEqual(list(), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    if (list().some(item => item.key === key)) run(['remove', key, 'both', '-y'], '', 0);
  }
});

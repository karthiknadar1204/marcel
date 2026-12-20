import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('production is the default and a local origin is still supported', () => {
  const env = { ...process.env };
  delete env.MARCEL_API_ORIGIN;
  const read = () => execFileSync(process.execPath, ['--input-type=module', '-e',
    "import { apiOrigin } from './dist/config/origin.js'; console.log(apiOrigin())"], { env, encoding: 'utf8' }).trim();
  assert.equal(read(), 'https://deploymarcel.space');
  env.MARCEL_API_ORIGIN = 'http://localhost:3004';
  assert.equal(read(), env.MARCEL_API_ORIGIN);
});

test('agent onboarding works offline, repeats safely and preserves user edits', t => {
  const home = mkdtempSync(join(tmpdir(), 'marcel-skill-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const run = (...args) => JSON.parse(execFileSync(process.execPath, ['dist/index.js', 'skill', ...args, '--json'], {
    env: { ...process.env, HOME: home, MARCEL_TOKEN: '' }, encoding: 'utf8',
  }));
  const expected = readFileSync('../skills/marcel/SKILL.md', 'utf8');
  assert.equal(run().markdown, expected);
  for (const agent of ['codex', 'claude', 'cursor', 'agents']) {
    const install = () => run('--install', agent);
    const { installed, path } = install();
    assert.equal(installed, true);
    assert.equal(path, join(home, '.' + agent, 'skills/marcel/SKILL.md'));
    assert.equal(readFileSync(path, 'utf8'), expected);
    assert.equal(install().installed, false);
    writeFileSync(path, 'local changes');
    assert.throws(install, error => JSON.parse(error.stdout).error.code === 'SKILL_CONFLICT');
    assert.equal(readFileSync(path, 'utf8'), 'local changes');
  }
});

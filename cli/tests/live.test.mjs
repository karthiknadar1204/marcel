import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const executable = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const cwd = process.env.MARCEL_TEST_REPOSITORY;

function run(args, token, status) {
  const result = spawnSync(process.execPath, [executable, ...args, '--json'], {
    cwd, encoding: 'utf8', timeout: 70_000,
    env: token ? { ...process.env, MARCEL_TOKEN: token } : process.env,
  });
  assert.equal(result.status, status, args[0] + ' failed ' + result.stderr);
  if (token) assert.ok(!result.stdout.includes(token) && !result.stderr.includes(token));
  return JSON.parse(result.stdout);
}

test('read-only automation cannot deploy, escalate, or access another project', { skip: !cwd }, () => {
  const project = run(['project'], null, 0);
  const key = run(['tokens', 'create', 'cli-integration', '--days', '1', '--project', project.id], null, 0);
  try {
    assert.equal(run(['whoami'], key.token, 0).projectId, project.id);
    assert.deepEqual(run(['projects'], key.token, 0).projects, [project]);
    assert.equal(run(['project', '--project', crypto.randomUUID()], key.token, 1).error.code, 'HTTP_403');
    assert.equal(run(['tokens', 'list'], key.token, 1).error.code, 'HTTP_403');
    assert.equal(run(['deploy', '--dry-run'], key.token, 1).error.code, 'HTTP_403');
    assert.equal(run(['deploy', '--prod', '--dry-run'], key.token, 1).error.code, 'HTTP_403');
    const { deployments } = run(['deployments'], key.token, 0);
    if (deployments.length) {
      const item = run(['inspect', deployments[0].id], key.token, 0);
      assert.equal(item.commitSha, deployments[0].commitSha);
      assert.equal(item.projectId, project.id);
    }
  } finally {
    run(['tokens', 'revoke', key.id], null, 0);
  }
  assert.equal(run(['whoami'], key.token, 1).error.code, 'HTTP_401');
});

test('linking again and verifying the current GitHub commit do not queue a build', { skip: !cwd }, () => {
  const before = run(['deployments'], null, 0).deployments.map(item => item.id);
  const link = run(['link'], null, 0);
  assert.equal(link.created, false);
  const plan = run(['deploy', '--dry-run'], null, 0);
  assert.equal(plan.projectId, link.project.id);
  assert.equal(plan.environment, 'preview');
  assert.equal(plan.commitSha, spawnSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).stdout.trim());
  assert.deepEqual(run(['deployments'], null, 0).deployments.map(item => item.id), before);
});

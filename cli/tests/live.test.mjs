import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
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
  const before = run(['tokens', 'list'], null, 0);
  const plan = run(['tokens', 'create', 'cli-integration', '--days', '1', '--project', project.id, '--dry-run'], null, 0);
  assert.ok(plan.dryRun && !plan.token);
  assert.equal(run(['tokens', 'list'], null, 0).length, before.length);
  const key = run(['tokens', 'create', 'cli-integration', '--days', '1', '--project', project.id], null, 0);
  try {
    assert.equal(run(['tokens', 'revoke', key.id, '--dry-run'], null, 0).id, key.id);
    assert.equal(run(['whoami'], key.token, 0).projectId, project.id);
    assert.deepEqual(run(['projects'], key.token, 0).projects, [project]);
    assert.equal(run(['project', '--project', crypto.randomUUID()], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['tokens', 'list'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['deploy', '--dry-run'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['deploy', '--prod', '--dry-run'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['production'], key.token, 0).project.id, project.id);
    assert.equal(run(['env', 'ls'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['domains', 'ls'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['logs'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['traces'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['metrics'], key.token, 4).error.code, 'HTTP_403');
    assert.equal(run(['resume', '--dry-run'], key.token, 4).error.code, 'HTTP_403');
    const { deployments } = run(['deployments'], key.token, 0);
    if (deployments.length) {
      assert.equal(run(['inspect', deployments[0].id, '--logs'], key.token, 4).error.code, 'HTTP_403');
      const item = run(['inspect', deployments[0].id], key.token, 0);
      assert.equal(item.commitSha, deployments[0].commitSha);
      assert.equal(item.projectId, project.id);
    }
  } finally {
    run(['tokens', 'revoke', key.id], null, 0);
  }
  assert.equal(run(['whoami'], key.token, 3).error.code, 'HTTP_401');
});

const releaseToken = process.env.MARCEL_TEST_PROJECT_TOKEN;

test('release plans validate history and leave the live route and build count unchanged', { skip: !cwd || !releaseToken }, () => {
  const read = args => run(args, releaseToken, 0);
  const reject = args => run(args, releaseToken, 1).error.code;
  const before = read(['production']);
  const { production, rollback } = before;
  assert.equal(read(['whoami']).projectId, before.project.id);
  assert.ok(production.current && rollback && production.autoAssign);
  const builds = read(['deployments']);
  const preview = builds.deployments.find(row => row.status === 'ready' && row.environment === 'preview');
  assert.ok(preview);
  assert.equal(read(['promote', preview.id, '--dry-run']).rebuild, true);
  assert.equal(read(['promote', rollback.id, '--dry-run']).rebuild, false);
  assert.equal(read(['rollback', '--dry-run']).deploymentId, rollback.id);
  assert.equal(reject(['rollback', preview.id, '--dry-run']), 'HTTP_409');
  assert.equal(reject(['promote', production.current.id, '--dry-run']), 'HTTP_409');
  assert.equal(reject(['resume', '--dry-run']), 'HTTP_409');
  assert.equal(reject(['rollback', '--revision', String(production.revision - 1), '--dry-run']), 'STALE_REVISION');
  assert.deepEqual(read(['releases']), before);
  assert.deepEqual(read(['deployments']), builds);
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

test('inspect replays recorded events in order and resumes after a known cursor', { skip: !cwd }, async t => {
  const { deployments } = run(['deployments', '--status', 'ready'], null, 0);
  const item = deployments[0];
  if (!item) return t.skip('Requires a completed deployment.');
  const result = spawnSync(process.execPath, [executable, 'inspect', item.id, '--wait', '--jsonl'],
    { cwd, encoding: 'utf8', timeout: 30_000 });
  assert.equal(result.status, 0);
  const rows = result.stdout.trim().split('\n').map(row => JSON.parse(row));
  const detail = rows.pop();
  assert.equal(detail.status, 'ready');
  assert.equal(detail.id, item.id);
  assert.ok(detail.previewUrl);
  assert.deepEqual([...new Set(rows.map(row => row.status))], ['queued', 'preparing', 'building', 'publishing', 'ready']);
  assert.ok(rows.every((row, i) => !i || row.sequence > rows[i - 1].sequence));
  const key = run(['tokens', 'create', 'cli-replay', '--days', '1', '--project', detail.projectId], null, 0);
  try {
    const { origin } = run(['doctor'], key.token, 0);
    const path = '/api/v1/cli/projects/' + detail.projectId + '/deployments/' + item.id + '/events';
    const response = await fetch(origin + path, {
      headers: { Authorization: 'Bearer ' + key.token, 'Last-Event-ID': String(rows.at(-2).sequence) },
      signal: AbortSignal.timeout(15_000), redirect: 'error',
    });
    assert.equal(response.status, 200);
    const chunk = await response.text();
    assert.equal(chunk.match(/^data:/gm)?.length, 1);
    assert.match(chunk, /"status":"ready"/);
  } finally {
    run(['tokens', 'revoke', key.id], null, 0);
  }
});

const domainToken = process.env.MARCEL_TEST_DOMAIN_TOKEN;
const domain = process.env.MARCEL_TEST_DOMAIN;

test('the linked project retains its active primary domain through CLI verification', { skip: !cwd || !domainToken || !domain }, () => {
  const read = args => run(['domains', ...args], domainToken, 0);
  const reject = args => run(['domains', ...args], domainToken, 1).error.code;
  const before = read(['list']);
  assert.equal(before.production.url, 'https://' + domain);
  const item = read(['inspect', domain.toUpperCase() + '.']);
  assert.ok(item.domain.primary && item.domain.active);
  assert.equal(item.domain.hostname, domain);
  assert.equal(item.records[0].value, item.domain.ownership.value);
  assert.equal(item.records.at(-1).value, item.domain.target);
  assert.equal(read(['remove', domain, '--dry-run']).id, item.domain.id);
  assert.equal(reject(['remove', domain]), 'CONFIRMATION_REQUIRED');
  assert.equal(reject(['add', domain, '--dry-run']), 'DOMAIN_EXISTS');
  assert.equal(run(['domains', 'ls', '--project', crypto.randomUUID()], domainToken, 4).error.code, 'HTTP_403');
  const verified = read(['verify', domain, '--wait', '--timeout', '45', '--yes']);
  assert.equal(verified.domain.id, item.domain.id);
  assert.equal(verified.httpStatus, 200);
  assert.deepEqual(read(['ls']), before);
});

const runtimeToken = process.env.MARCEL_TEST_OBSERVABILITY_TOKEN;
const site = process.env.MARCEL_TEST_SITE_URL;

test('trace inspection, pagination, build logs and metrics agree for a live deployment', { skip: !cwd || !runtimeToken }, () => {
  const read = args => run(args, runtimeToken, 0);
  const { production, rollback } = read(['production']);
  const deployment = production.current.id;
  const filters = ['--deployment', deployment, '--since', '7d', '--limit', '1'];
  const page = read(['traces', ...filters]);
  assert.equal(page.rows.length, 1);
  const row = page.rows[0];
  assert.equal(row.deploymentId, deployment);
  const request = read(['traces', 'inspect', row.requestId]);
  assert.equal(request.traceId, row.traceId);
  assert.equal(request.spans.length, row.spanCount);
  const logs = read(['logs', ...filters, '--trace', row.traceId, '--search', row.requestId]);
  assert.equal(logs.rows[0].requestId, row.requestId);
  if (page.next) {
    const next = read(['traces', ...filters, '--cursor', page.next]);
    assert.notEqual(next.rows[0].requestId, row.requestId);
  }
  assert.equal(read(['logs', '--build', '--deployment', deployment]).id, deployment);
  const args = ['metrics', '--deployment', deployment, '--routes', '--series', '--period', '7d'];
  if (rollback) args.push('--compare', rollback.id);
  const report = read(args);
  assert.ok(report.metrics.requests > 0);
  assert.equal(report.series.length, 60);
  assert.equal(report.series.reduce((sum, point) => sum + point.metrics.requests, 0), report.metrics.requests);
  assert.ok(report.routes.length > 0 && report.routes.length <= 20);
  if (rollback) assert.equal(report.comparison.deploymentId, rollback.id);
  assert.equal(run(['metrics', '--project', crypto.randomUUID()], runtimeToken, 4).error.code, 'HTTP_403');
});

test('live requests arrive once and open the same trace by ID', { skip: !cwd || !runtimeToken || !site, timeout: 105000 }, async () => {
  const { production } = run(['production'], runtimeToken, 0);
  assert.equal(site, production.url);
  const path = '/writing/__marcel-cli-' + crypto.randomUUID();
  const args = ['logs', '--follow', '--timeout', '90', '--path', path, '--env', 'production', '--jsonl'];
  const child = spawn(process.execPath, [executable, ...args], { cwd, env: { ...process.env, MARCEL_TOKEN: runtimeToken } });
  const seen = [];
  let status;
  let stopping;
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      assert.ok(!line.includes(runtimeToken));
      const event = JSON.parse(line);
      assert.ok(!event.error);
      if (event.type === 'ready') {
        const response = await fetch(new URL(path, site), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
        status = response.status;
        await response.arrayBuffer();
      } else {
        seen.push(event);
        if (event.status && event.duration != null && !stopping) {
          setTimeout(() => {
            stopping = Date.now();
            child.kill('SIGINT');
          }, 1500).unref();
        }
      }
    }
    assert.ok(stopping && Date.now() - stopping < 3000, 'Log following must stop promptly on SIGINT');
    const row = seen.at(-1);
    assert.ok(status && row);
    assert.equal(row.path, path);
    assert.equal(row.status, status);
    assert.equal(row.deploymentId, production.current.id);
    assert.equal(seen.filter(event => event.type === 'log').length, 1);
    const trace = run(['traces', 'inspect', row.requestId], runtimeToken, 0);
    assert.equal(trace.traceId, row.traceId);
    assert.equal(trace.path, path);
    assert.ok(trace.spans.length > 0);
  } finally {
    child.kill();
  }
});

const analyticsToken = process.env.MARCEL_TEST_ANALYTICS_TOKEN;

test('linked analytics setup is idempotent and all reports use the verified site', {skip: !cwd || !analyticsToken}, () => {
  const read = (...args) => run(['analytics', ...args], analyticsToken, 0);
  const plan = read('setup', '--dry-run');
  assert.equal(plan.create, false);
  assert.deepEqual(plan.changes, []);
  const state = read('verify');
  assert.ok(state.verified && state.lastPageview && state.site.installedAt);
  assert.equal(state.site.domain, plan.domain);
  const overview = read('overview', '--period', 'all', '--compare', 'previous');
  assert.ok(overview.current.pageviews >= 1);
  assert.equal(overview.previousRange.to, overview.range.from);
  assert.equal(overview.range.to - overview.range.from, overview.previousRange.to - overview.previousRange.from);
  const { scopes } = run(['whoami'], analyticsToken, 0);
  const money = scopes.includes('revenue:read');
  const privateFields = /"(revenue|payments|customers|revenuePerVisitor|conversionRate)":/;
  if (!money) {
    assert.doesNotMatch(JSON.stringify(overview), privateFields);
    assert.equal(run(['analytics', 'revenue'], analyticsToken, 4).error.code, 'HTTP_403');
  }
  for (const report of ['pages','countries','sources','devices','goals','funnels','bots','revenue','realtime']) {
    if (report === 'revenue' && !money) continue;
    const data = read(report, ...(['realtime','revenue'].includes(report) ? [] : ['--limit','1','--compare','previous']));
    assert.equal(data.report, report);
    if (!money) assert.doesNotMatch(JSON.stringify(data), privateFields);
    assert.equal(data.domain, state.site.domain);
    if (Array.isArray(data.current)) assert.ok(data.current.length <= 1 && data.previous.length <= 1);
    assert.doesNotMatch(JSON.stringify(data), /"(?:webhook_secret|api_key|key_hash|visitor_id|email|share_token)":/);
  }
  const funnel = read('funnels', '--step', 'page:/', '--step', 'page:/*', '--period', 'all').current[0];
  assert.ok(funnel.steps[1].visitors <= funnel.steps[0].visitors);
  assert.equal(read('overview','--filter','page=/'+crypto.randomUUID()).current.visitors, 0);
  assert.equal(run(['analytics','overview','--project',crypto.randomUUID()], analyticsToken, 4).error.code, 'HTTP_403');
});

const agentToken = process.env.MARCEL_TEST_AGENT_TOKEN;

test('a preview agent can plan rebuilds and read bounded history without changing production', { skip: !cwd || !agentToken }, () => {
  const read = (...args) => run(args, agentToken, 0);
  const { projectId, scopes } = read('whoami');
  assert.ok(projectId && scopes.includes('deployments:preview'));
  assert.ok(!scopes.includes('deployments:production'));
  const before = read('production');
  const builds = read('deployments');
  const preview = builds.deployments.find(d => d.status === 'ready' && d.environment === 'preview');
  assert.ok(preview);
  assert.equal(read('link', '--dry-run').project.id, projectId);
  assert.equal(read('projects', '--page', '2', '--limit', '1').projects.length, 0);
  assert.deepEqual(read('deployments', '--limit', '1').deployments, builds.deployments.slice(0, 1));
  assert.deepEqual(read('deployments', '--limit', '1', '--page', '2').deployments, builds.deployments.slice(1, 2));
  assert.deepEqual(read('production', '--limit', '1').releases, before.releases.slice(0, 1));
  const plan = read('redeploy', preview.id, '--dry-run', '--no-cache');
  assert.equal(plan.commitSha, preview.commitSha);
  assert.ok(plan.dryRun && !plan.restoreCache);
  assert.equal(run(['cancel', preview.id, '--dry-run'], agentToken, 1).error.code, 'HTTP_409');
  for (const args of [
    ['deploy', '--prod', '--dry-run', '--yes'], ['redeploy', preview.id, '--prod', '--dry-run'],
    ['promote', preview.id, '--dry-run'], ['resume', '--dry-run'], ['cancel', before.production.current.id, '--dry-run'],
    ['domains', 'list'], ['env', 'list'], ['tokens', 'list'], ['analytics', 'revenue'],
  ]) {
    const { error } = run(args, agentToken, 4);
    assert.equal(error.code, 'HTTP_403');
    assert.equal(error.retryable, false);
    assert.ok(error.hint);
  }
  assert.deepEqual(read('production'), before);
  assert.deepEqual(read('deployments'), builds);
});

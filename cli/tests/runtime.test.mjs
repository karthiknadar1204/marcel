import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { summarize, values } from '../dist/api/metrics.js';
import { minutes, runtimeParams } from '../dist/api/runtime.js';

test('runtime filters respect retention, exact statuses and request duration', () => {
  assert.equal(minutes('1m'), 1);
  assert.equal(minutes('12h'), 720);
  assert.equal(minutes('7d'), 10080);
  for (const value of ['0m', '31s', '-1h', '169h', '8d', '1.5h']) {
    assert.throws(() => minutes(value), { code: 'INVALID_RANGE' });
  }
  const params = runtimeParams({ status: '500', minDuration: '0', method: 'get', path: '/a & b' }, 60);
  assert.equal(params.get('status'), '500');
  assert.equal(params.get('method'), 'GET');
  assert.equal(params.get('minimum'), '0');
  assert.equal(params.get('path'), '/a & b');
  for (const options of [{ env: 'all' }, { deployment: 'prod' }, { minDuration: 'NaN' }, { status: '600' },
    { status: '5' }, { trace: 'bad' }, { level: 'critical' }]) {
    assert.throws(() => runtimeParams(options, 60), { code: 'INVALID_FILTER' });
  }
});

test('ambiguous log and trace commands fail before accessing credentials', () => {
  for (const args of [['logs', '--follow'], ['logs', '--build', '--since', '5m'], ['logs', '--timeout', '5'],
    ['traces', '--slow', '--min-duration', '5'], ['traces', 'inspect', 'invalid'], ['logs', '--limit', '101']]) {
    const run = spawnSync(process.execPath, ['dist/index.js', ...args, '--project', crypto.randomUUID(), '--json'],
      { encoding: 'utf8', env: { ...process.env, MARCEL_TOKEN: '' } });
    assert.equal(run.status, 2);
    assert.match(JSON.parse(run.stdout).error.code, /^(USAGE|INVALID_ID|INVALID_LIMIT)$/);
  }
});

test('empty buckets preserve unavailable rates and timings, and totals use whole-window counts', () => {
  const totals = { total: 10, failed: 2, p50: 10, p95: 500, timed: 8 };
  assert.equal(values(totals, 'error-rate')['error-rate'], 20);
  assert.equal(values(totals, 'coverage').coverage, 80);
  const data = summarize({ start: 0, interval: 60000, totals, series: [{ bucket: 2, ...totals }] }, undefined, true);
  assert.equal(data.series.length, 60);
  assert.equal(data.series[2].metrics.latency.p95Ms, 500);
  assert.equal(data.series[2].timestamp, '1970-01-01T00:00:02.000Z');
  assert.equal(data.series[1].metrics.requests, 0);
  assert.equal(data.series[1].metrics.latency.p95Ms, null);
  assert.equal(data.series[1].metrics['error-rate'], null);
  assert.equal(data.series[1].metrics.compute, null);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { FunnelStat } from '../components/analytics/lib/api';
import { FunnelResults } from '../components/analytics/components/FunnelResults';

function report(counts: number[]) {
  const steps = counts.map((visitors, index): FunnelStat => ({
    type: index === 0 ? 'page' : 'goal',
    value: index === 0 ? '/' : 'goal_' + index,
    visitors,
  }));
  const html = renderToStaticMarkup(createElement(FunnelResults, { steps }));
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
}

test('one visitor completing every step shows full completion without a negative loss', () => {
  const result = report([1, 1, 1]);
  assert.match(result, /100% completion/);
  assert.match(result, /1 visitor started/);
  assert.doesNotMatch(result, /1 visitors|[−-]0%/);
  assert.equal(result.match(/0% drop-off/g)?.length, 2);
});

test('reach is relative to the first step and drop-off is relative to the preceding step', () => {
  const result = report([5, 3, 1]);
  assert.match(result, /20% completion/);
  assert.match(result, /60% reached 40% drop-off/);
  assert.match(result, /20% reached 66\.7% drop-off/);
});

test('no traffic is distinct from losing all visitors after the first step', () => {
  assert.match(report([0, 0]), /No visitors reached the first step/);
  const result = report([2, 0, 0]);
  assert.match(result, /0% completion/);
  assert.deepEqual(result.match(/[\d.]+% drop-off/g), ['100% drop-off']);
  assert.doesNotMatch(result, /NaN|Infinity/);
});

test('a small loss still shows up when the rounded rate would be zero', () => {
  const result = report([10000, 9999]);
  assert.match(result, /&gt;99.9% completion/);
  assert.match(result, /&lt;0.1% drop-off/);
});

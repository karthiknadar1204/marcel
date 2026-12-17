import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportParams } from '../dist/api/analytics.js';

test('analytics preserves ordered funnel steps, characters and multiple filters', () => {
  const params = reportParams('funnels', { env: 'preview', filter: ['page=/a&b', 'utm_source=a=b'],
    step: ['page:/', 'page:/posts/*', 'goal:signup'], from: '2026-02-01', to: '2026-02-28', compare: 'previous' });
  assert.deepEqual(JSON.parse(params.get('filters')), { page: '/a&b', utm_source: 'a=b' });
  assert.deepEqual(JSON.parse(params.get('steps')), [{type:'page',value:'/'},{type:'page',value:'/posts/*'},{type:'goal',value:'signup'}]);
  assert.equal(params.get('compare'), 'previous');
  assert.equal(params.has('period'), false);
});

test('invalid ranges, filters and steps fail before reading credentials', () => {
  for (const invalid of [{env:'dev'}, {period:'w'}, {from:'2026-02-29',to:'2026-03-01'},
    {from:'2026-02-02',to:'2026-02-01'}, {to:'2026-02-02'}, {period:'30d',from:'2026-01-01',to:'2026-02-01'},
    {filter:['bad=value']}, {filter:['source=blog','source=google']}, {filter:['__proto__=bad']},
    {step:['page:/']}, {step:['page:/','unknown:goal']}, {compare:'month'}, {limit:'21'}]) {
    assert.throws(() => reportParams('funnels', {env:'production', ...invalid}));
  }
});

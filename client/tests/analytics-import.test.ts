import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateDatafastFiles, generateMinilyticsImport, parseCsv } from '../components/analytics/shared/importDatafast';

test('analytics CSV imports preserve repeat visits and goals across batch boundaries', () => {
  const files = [
    { filename:'visitors.csv', ...parseCsv('date,visitors,sessions,pageviews\n2026-12-01,2,4,7') },
    { filename:'goals.csv', ...parseCsv('date,goal,events\n2026-12-01,signup,5') },
  ];
  const {days} = aggregateDatafastFiles(files,'USD');
  const batches = generateMinilyticsImport(days,'site','example.test','USD',2);
  assert.equal(batches.length, 2);
  assert.equal(batches.flatMap(b=>b.visitors).length, 2);
  const sessions = batches.flatMap(b=>b.sessions);
  assert.equal(sessions.length, 4);
  assert.equal(new Set(sessions.map(s=>s.visitor_id)).size, 2);
  assert(sessions.every(s=>s.country===null));
  const events = batches.flatMap(b=>b.events);
  assert.equal(events.filter(e=>e.type==='pageview').length, 7);
  assert.equal(events.filter(e=>e.type==='goal').length, 5);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const tracer = require('../tracing.cjs');
const http = require('node:http');
const { once } = require('node:events');
const { Client } = require('pg');

test('a request retains its parent, HTTP calls and PostgreSQL timings without parameters', async t => {
  const server = http.createServer((request, response) => response.end(request.headers.traceparent));
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const traceId = '49271d7bb98c3b6021f660442a6ad104';
  const parent = '22c8bb8fca1eb29c';
  const event = { headers: { traceparent: '00-' + traceId + '-' + parent + '-01' } };
  const record = { spans: [] };
  await tracer.run(event, record, text => text, async () => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/?secret=hidden');
    assert.ok((await response.text()).includes(traceId));
    if (!process.env.TEST_POSTGRES) return;
    const client = new Client({ connectionString: process.env.TEST_POSTGRES });
    await client.connect();
    try {
      await client.query('SELECT pg_sleep(0.06), $1::text', ['hidden']);
    } finally {
      await client.end();
    }
  });
  assert.equal(record.traceId, traceId);
  assert.equal(record.parent, parent);
  assert.ok(record.spans.some(span => span.parent === record.root));
  assert.ok(record.spans.some(span => span.kind === 'server'));
  if (process.env.TEST_POSTGRES) assert.ok(record.spans.some(span => span.kind === 'database' && span.duration >= 50));
  assert.doesNotMatch(JSON.stringify(record), /secret|hidden|pg_sleep/);
});

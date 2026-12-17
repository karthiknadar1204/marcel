import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostname } from '../dist/api/domains.js';
import { describeDomain, dnsRecords, nextStep } from '../dist/output/domains.js';

test('normalizes hostnames and rejects URLs, IP addresses and malformed labels', () => {
  assert.equal(hostname(' EXAMPLE.com. '), 'example.com');
  assert.equal(hostname('*.Bücher.de'), '*.xn--bcher-kva.de');
  for (const input of ['https://example.com', 'example.com:80', 'example.com/path', 'example.com..',
    '127.0.0.1', '127.1', 'localhost', 'user@example.com', '*.*.net', 'a..example.org', 'id.cloudfront.net', 'id.on.aws']) {
    assert.throws(() => hostname(input), { code: 'INVALID_DOMAIN' }, input);
  }
});

const ownership = { name: '_marcel.example.com', value: 'marcel-verification=test' };
const target = 'group.cloudfront.net';
const root = {
  hostname: 'example.com', apex: true, zone: 'example.com', ownership, target,
  challenge: { name: '_cf-challenge.example.com', value: target }, mode: 'cloudfront',
  verified: true, provisioned: false, routing: false, tls: 'pending', removing: false,
  active: false, primary: false, redirect: false, validationUrl: null, validationRedirect: null,
};

test('managed DNS exposes only the correct records for the current step and DNS zone', () => {
  const first = describeDomain({ ...root, verified: false }, true, 'project');
  assert.deepEqual(first.data.records, [{ ...ownership, type: 'TXT', relative: '_marcel' }]);
  assert.match(first.text, /marcel domains verify example.com --project project --wait/);
  assert.deepEqual(dnsRecords(root).slice(1), [
    { ...root.challenge, type: 'TXT', relative: '_cf-challenge' },
    { name: root.hostname, relative: '@', type: 'ALIAS', value: target },
  ]);
  const nested = { ...root, hostname: 'docs.example.com', apex: false, challenge: null,
    ownership: { ...ownership, name: '_marcel.docs.example.com' } };
  assert.deepEqual(dnsRecords(nested).map(row => [row.type, row.relative]), [['TXT', '_marcel.docs'], ['CNAME', 'docs']]);
  assert.deepEqual(dnsRecords({ ...root, removing: true }), []);
  assert.match(nextStep(root, false), /Deploy to production/);
  assert.match(nextStep({ ...root, tls: 'expired' }, true), /expired/);
});

test('an existing host gets validation instructions before a DNS cutover', () => {
  const current = { ...root, mode: 'self-hosted', challenge: null, provisioned: true,
    validationUrl: 'example.com/.well-known/check', validationRedirect: 'validation.example.org/check' };
  const result = describeDomain(current, true, 'project');
  assert.match(result.text, /HTTP 301/);
  assert.ok(result.text.includes(current.validationUrl) && result.text.includes(current.validationRedirect));
  assert.equal(result.data.records.length, 1);
  assert.equal(dnsRecords({ ...current, tls: 'active' }).at(-1).type, 'ALIAS');
});

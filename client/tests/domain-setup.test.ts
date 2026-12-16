import assert from "node:assert/strict";
import test from "node:test";
import { domainSetup, recordName } from "../components/domains/setup";

const root = {
  mode: "cloudfront", apex: true, verified: true, provisioned: false,
  target: "group.cloudfront.net", routing: false, tls: "pending",
} as const;

test("a root domain progresses from Marcel verification to CloudFront, routing and HTTPS", () => {
  const initial = domainSetup({ ...root, verified: false, target: null }, true);
  assert.equal(initial.current, "ownership");
  assert.deepEqual(initial.order, ["ownership", "challenge", "routing", "https"]);
  assert.equal(domainSetup(root, true).current, "challenge");
  const provisioned = { ...root, provisioned: true };
  assert.equal(domainSetup(provisioned, true).current, "routing");
  const routed = { ...provisioned, routing: true };
  assert.equal(domainSetup(routed, true).current, "https");
  assert.equal(domainSetup({ ...routed, tls: "active" }, true).current, undefined);
});

test("a saved verification waits for production and a real endpoint", () => {
  const pending = { ...root, target: null };
  assert.equal(domainSetup(pending, false).current, "production");
  assert.equal(domainSetup(pending, true).current, "prepare");
});

test("a managed subdomain uses a CNAME without the root TXT step", () => {
  const subdomain = domainSetup({ ...root, apex: false }, true);
  assert.deepEqual(subdomain.order, ["ownership", "routing", "https"]);
  assert.equal(subdomain.current, "routing");
});

test("an existing site validates HTTPS before switching DNS", () => {
  const migrating = { ...root, mode: "self-hosted", provisioned: true } as const;
  const setup = domainSetup(migrating, true);
  assert.deepEqual(setup.order, ["ownership", "https", "routing"]);
  assert.equal(setup.current, "https");
  assert.equal(domainSetup({ ...migrating, tls: "active" }, true).current, "routing");
});

test("relative names remove exactly the DNS zone suffix", () => {
  assert.equal(recordName("example.co.uk", "example.co.uk"), "@");
  assert.equal(recordName("_cf-challenge.example.co.uk", "example.co.uk"), "_cf-challenge");
  assert.equal(recordName("_marcel.www.example.co.uk", "example.co.uk"), "_marcel.www");
  assert.equal(recordName("*.docs.example.co.uk", "example.co.uk"), "*.docs");
  assert.equal(recordName("www.example.com", null), "www.example.com");
  assert.equal(recordName("badexample.com", "example.com"), "badexample.com");
});

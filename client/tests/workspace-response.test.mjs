import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.MARCEL_TEST_ORIGIN ?? "http://localhost:3000";

for (const [path, login] of [
  ["/example-1000", "/login"],
  ["/example-1000/account", "/login"],
  ["/example-1000/import", "/login?next=import"],
  ["/example-1000/projects/sample-draft", "/login"],
  ["/example-1000/projects/sample-draft/domains", "/login"],
  ["/example-1000/projects/sample-draft/environment", "/login"],
  ["/example-1000/projects/sample-draft/settings", "/login"],
  ["/example-1000/projects/sample-draft/logs", "/login"],
  ["/example-1000/projects/sample-draft/build-logs", "/login"],
  ["/example-1000/projects/sample-draft/traces", "/login"],
  ["/example-1000/projects/sample-draft/analytics", "/login"],
  ["/example-1000/projects/sample-draft/observability", "/login"],
  ["/example-1000/projects/sample-draft/deployments?view=releases", "/login"],
  ["/example-1000/projects/sample-draft/deployments/sample-build", "/login"],
]) {
  test(`signed-out GET ${path} redirects before streaming the workspace`, async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), origin).href, new URL(login, origin).href);
  });
}

test("runtime history, CDN, detail and live endpoints require a session", async () => {
  const path = `/api/projects/${crypto.randomUUID()}/runtime`;
  for (const suffix of ["", "/" + crypto.randomUUID(), "/events", "/cdn"]) {
    const response = await fetch(new URL(path + suffix, origin), { redirect: "manual" });
    assert.equal(response.status, 401);
  }
});

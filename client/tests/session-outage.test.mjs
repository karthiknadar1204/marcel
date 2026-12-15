import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.MARCEL_TEST_OFFLINE_ORIGIN;
const headers = { cookie: "marcel.session_token=outage-test" };

test("a failed session request keeps the original page available for retry", { skip: !origin }, async () => {
  const project = "/example-1000/projects/sample-draft";
  for (const path of [
    "/login", "/example-1000", "/example-1000/import?repository=123", project,
    project + "/logs", project + "/traces", project + "/observability", project + "/analytics",
    project + "/deployments?view=releases", project + "/deployments/sample-build",
  ]) {
    const response = await fetch(new URL(path, origin), { headers, redirect: "manual" });
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.has("set-cookie"), false);
    const page = await response.text();
    assert.match(page, /<button[^>]*>Try again<\/button>/);
    assert.doesNotMatch(page, /fetch failed|<h1[^>]*>Workspace overview|Import Git repository|Continue with Google/);
  }
});

test("dashboard callbacks report a temporary session outage without redirecting to sign-in", { skip: !origin }, async () => {
  for (const path of ["/dashboard", "/dashboard/import?github=connected"]) {
    const response = await fetch(new URL(path, origin), { headers, redirect: "manual" });
    assert.equal(response.status, 503, path);
    assert.equal(response.headers.has("set-cookie"), false);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
});

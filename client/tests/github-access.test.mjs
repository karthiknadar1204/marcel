import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.MARCEL_TEST_ORIGIN ?? "http://localhost:3000";
const apiOrigin = process.env.MARCEL_API_ORIGIN ?? "http://localhost:3004";

for (const path of [
  "/example-1000/import?repository=123",
  "/dashboard/import?github=connected",
  "/dashboard/import?github=manage&account=42",
  "/dashboard/import?setup_action=install&installation_id=42",
]) {
  test(`a signed-out user must sign in before opening ${path}`, async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), origin).href, new URL("/login?next=import", origin).href);
  });
}

for (const query of ["", "?account=42"]) {
  test(`Hono requires a Marcel session for /repositories${query}`, async () => {
    const response = await fetch(new URL(`/api/github/repositories${query}`, apiOrigin));
    assert.equal(response.status, 401);
    assert.match(response.headers.get("cache-control"), /no-store/);
  });
}

test("additional repository pages require a session through Next.js", async () => {
  const response = await fetch(new URL("/api/github/repositories/2?account=42", origin));
  assert.equal(response.status, 401);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

for (const [action, status] of [["link-social", 401], ["sign-in/social", 403]]) {
  test(`GitHub ${action} cannot start a signed-out connection`, async () => {
    const response = await fetch(new URL(`/api/auth/${action}`, origin), {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "github", callbackURL: "/dashboard/import?github=connected", disableRedirect: true }),
    });
    assert.equal(response.status, status);
  });
}

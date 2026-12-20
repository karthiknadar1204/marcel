import { expect, test } from "@playwright/test";

test("public agent setup targets one workspace and keeps setup separate from deployment", async ({ request }) => {
  for (const workspace of ["", "example-team-1012", "other-1000"]) {
    const response = await request.get("/get-started.md", { params: workspace ? { workspace } : {} });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/markdown");
    expect(response.headers()["cache-control"]).toContain("no-store");
    const guide = await response.text();
    expect(guide).toContain(workspace ? `\`${workspace}\`` : "Confirm the active workspace");
    expect(guide).toContain("@karthiknadar1204/marcel-cli");
    expect(guide).toContain("marcel login --no-browser");
    expect(guide).toContain("marcel doctor --json");
    expect(guide).toContain("marcel skill --install codex");
    expect(guide).not.toMatch(/marcel (deploy|link|promote)\b|mcl_[\w-]{43}/);
  }
});

test("setup rejects ambiguous or unsafe workspace instructions", async ({ request }) => {
  for (const slug of ["", "a-1000&workspace=b-1001", "test%0Adeploy-1000", "../abc-1000", "a".repeat(150) + "-1000"]) {
    const response = await request.get("/get-started.md?workspace=" + slug);
    expect(response.status()).toBe(400);
    expect(await response.text()).toBe("Invalid workspace.");
  }
});

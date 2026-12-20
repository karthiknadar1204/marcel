import { expect, test } from "@playwright/test";
import schema from "../lib/docs/commands.json";

for (const width of [320, 375, 768, 1440]) {
  test(`public docs work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const docs = nav.getByRole("link", { name: "Docs" });
    await expect(docs).toBeInViewport({ ratio: 1 });
    await expect(nav.getByRole("link", { name: "Sign in" })).toBeInViewport({ ratio: 1 });
    await docs.click();
    await expect(page).toHaveURL("/docs");
    await expect(page.getByRole("heading", { level: 1, name: "Marcel CLI" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width < 821) await page.getByRole("button", { name: "Open documentation menu" }).click();
    const sidebar = page.getByRole("navigation", { name: "CLI documentation" });
    await sidebar.getByRole("link", { name: "Web analytics" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Set up web analytics" })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("link", { name: "all analytics commands" }).click();
    await expect(page).toHaveURL("/docs/commands/analytics");
    await page.getByRole("link", { name: /marcel analytics overview/ }).click();
    await expect(page.getByRole("heading", { name: "marcel analytics overview", level: 1 })).toBeVisible();
    expect((await page.reload())?.status()).toBe(200);
    await expect(page.getByText("--compare <period>", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
}

test("search works with the keyboard and the copy button writes plain commands", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/docs");
  await page.getByRole("button", { name: "Copy command" }).first().click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("npm install -g @karthiknadar1204/marcel-cli");
  await page.keyboard.press("Control+k");
  const query = page.getByRole("combobox");
  await expect(query).toBeFocused();
  await query.fill("xyzxyzxyzxyz");
  await expect(page.getByText(/No matches/)).toBeVisible();
  await query.fill("marcel domains verify");
  await query.press("Enter");
  await expect(page).toHaveURL("/docs/commands/domains/verify");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Search docs" }).click();
  await query.fill("Coding agents");
  await query.press("Enter");
  await expect(page).toHaveURL("/docs/agents");
  await page.getByRole("button", { name: "Copy prompt" }).first().click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("https://deploymarcel.space/get-started.md");
});

test("headings, browser history and adjacent pages have stable URLs", async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 750 });
  await page.goto("/docs");
  const toc = page.getByRole("navigation", { name: "On this page" });
  await toc.getByRole("link", { name: "Link your repository" }).click();
  await expect(page).toHaveURL("/docs#link");
  await expect(toc.getByRole("link", { name: "Link your repository" })).toHaveAttribute("aria-current", "location");
  const heading = page.getByRole("heading", { name: "Link your repository" });
  await expect(heading).toBeInViewport({ ratio: 1 });
  await page.getByRole("navigation", { name: "Adjacent guides" }).getByRole("link", { name: /Coding agents/ }).click();
  await expect(page).toHaveURL("/docs/agents");
  await page.goBack();
  await expect(page).toHaveURL("/docs#link");
});

test("every command has a public reference with matching usage and flags", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.goto("/docs/commands");
  const links = await page.getByRole("article").getByRole("link").evaluateAll(elements =>
    elements.map(element => element.getAttribute("href")));
  for (const command of schema.commands) {
    const url = "/docs/commands/" + command.path.replaceAll(" ", "/");
    expect(links).toContain(url);
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    const html = await response.text();
    const escape = (s: string) => s.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    expect(html.includes(escape(command.usage)), url).toBe(true);
    for (const option of command.options) expect(html.includes(escape(option.flags)), option.flags).toBe(true);
  }
  expect((await request.get("/docs/commands/does-not-exist")).status()).toBe(404);
});

test("the reference distinguishes a runnable command from its subcommand", async ({ page }) => {
  await page.goto("/docs/commands/traces");
  await expect(page.locator(".docs-usage")).toHaveText("marcel traces [options]");
  await expect(page.getByRole("link", { name: /marcel traces inspect/ })).toBeVisible();
  await page.getByRole("link", { name: /marcel traces inspect/ }).click();
  await expect(page.locator(".docs-snippet code")).toHaveText("marcel traces inspect REQUEST_ID");
  await expect(page.getByRole("button", { name: "Copy command" })).toBeVisible();
});

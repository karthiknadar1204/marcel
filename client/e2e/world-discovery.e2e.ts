import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("project cards, saved projects and direct links work with and without the 3D city", async ({page}) => {
  await page.goto("/world");
  await button(page, "Explore projects").click();
  await button(page, "Browse project cards").click();
  await page.getByLabel("Search project cards").fill("threejs.org");
  await expect(page.locator(".mw-project-card")).toHaveCount(1);
  await page.locator(".mw-project-card").click();
  await button(page, "Save project").click();
  await button(page, "Projects").click();
  await page.getByLabel("Search project cards").clear();
  await button(page, "Saved").click();
  await expect(page.locator(".mw-project-card")).toHaveCount(1);
  await page.locator(".mw-project-card").click();
  await button(page, "Enter studio").click();
  await expect(page.locator(".mw-studio-intro")).toContainText("Three.js");
  await button(page, "Hide welcome card").click();
  await expect(page.locator(".mw-studio-intro")).toHaveCount(0);
  await button(page, "Next project").click();
  await expect(page.locator(".mw-studio-intro")).toBeVisible();
  await page.setViewportSize({width: 375, height: 740});
  await page.goto("/world/discover/pick-threejs");
  await expect(page.locator(".mw-project-page")).toContainText("Three.js");
  await expect(page.locator("canvas")).toHaveCount(0);
  await button(page, "Next card").click();
  const name = await page.locator("h2").innerText();
  await page.reload();
  await expect(page.locator("h2")).toHaveText(name);
  await expect(page.locator(".mw-public")).toHaveJSProperty("scrollWidth", 375);
  await page.getByText("Find in world").click();
  await expect(page.locator(".mw-near")).toContainText(name);
});

test("a public guide is searchable by maker and project needs, and removed with its studio", async ({page, browser, baseURL}) => {
  test.skip(!process.env.WORLD_TEST_URL || process.env.WORLD_WEEKLY_TEST !== "1", "Requires isolated World API");
  const id = randomUUID().slice(0, 10);
  const visitor = await browser.newPage({baseURL});
  await page.goto("/world");
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill(id + ".example.org");
  await page.getByText("Builder profile and tags").click();
  await page.getByLabel("Made by").fill("Studio " + id);
  await page.getByLabel("Looking for").fill("Beta readers");
  await page.getByPlaceholder("Design, iOS, productivity").fill("prose, review");
  const creation = page.waitForResponse(r => r.url().endsWith("/api/world/studios") && r.request().method() === "POST");
  await button(page, "Publish studio").click();
  const response = await creation;
  expect(response.status()).toBe(201);
  const {studio} = await response.json();
  try {
    await visitor.goto("/world/discover");
    await button(visitor, "Looking for help").click();
    await visitor.getByLabel("Search project cards").fill("review " + id);
    await visitor.locator(".mw-project-card").click();
    await expect(visitor.locator(".mw-guide")).toContainText("Beta readers");
    await expect(visitor).toHaveURL(new RegExp(studio.slug + "$"));
    await expect(visitor.locator(".mw-guide")).toContainText("Studio " + id);
  } finally {
    const removal = await page.request.delete("/api/world/studios/" + studio.slug, {data:{}});
    expect(removal.ok()).toBeTruthy();
  }
  await visitor.reload();
  await expect(visitor.getByRole("status")).toContainText("left the directory");
  await visitor.close();
});

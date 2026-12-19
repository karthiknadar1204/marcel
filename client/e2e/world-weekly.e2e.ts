import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("two guests see the same weekly entry, independent ballots and a live withdrawal", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(
    process.env.WORLD_WEEKLY_TEST !== "1" || !process.env.WORLD_TEST_URL,
    "Requires an isolated World API with an open plot",
  );
  test.setTimeout(90000);
  const host = randomUUID() + ".example.org";
  const name = "Studio " + host.slice(0, 6);
  const visitor = await browser.newPage({ baseURL });
  let slug: string | undefined;
  try {
    await Promise.all([page.goto("/world"), visitor.goto("/world")]);
    for (const view of [page, visitor]) await expect(view.locator(".mw-brand i.is-online")).toBeVisible();
    await visitor.keyboard.press("l");
    await expect(visitor.locator(".mw-week-count")).toBeVisible();
    await button(page, "Add project").click();
    await page.getByLabel("Project link").fill(host);
    await page.getByLabel("Studio name").fill(name);
    await page.getByRole("button", { name: /Neon District/ }).click();
    const submission = page.waitForResponse(
      (r) => r.url().endsWith("/api/world/studios") && r.request().method() === "POST",
    );
    await button(page, "Publish studio").click();
    const result = await submission;
    expect(result.status()).toBe(201);
    slug = (await result.json()).studio.slug;
    await button(page, "Enter studio").click();
    await button(page, "Decorate").click();
    await button(page, "Layouts").click();
    await button(page, "Empty studio").click();
    await button(page, "Furniture").click();
    await button(page, "Add framed poster").click();
    const buffer = await page.locator(".mw-catalog").screenshot();
    await page.getByLabel("Choose artwork").setInputFiles({ name: "art.png", mimeType: "image/png", buffer });
    await expect(button(page, "Remove image")).toBeVisible();
    const artPath = "/api/world/studios/" + slug + "/art/0";
    const images: number[] = [];
    visitor.on("response", (response) => {
      if (new URL(response.url()).pathname === artPath) images.push(response.status());
    });
    await button(page, "Save layout").click();
    await expect(button(page, "Decorate")).toBeVisible();
    const entry = visitor.locator(".mw-entrant").filter({ hasText: name });
    await expect(entry).toContainText("Neon District");
    await button(visitor, "Upvote " + name).click();
    await expect(button(page, "Upvote " + name)).toContainText("1");
    await button(page, "Upvote " + name).click();
    await expect(button(visitor, "Upvoted " + name)).toContainText("2");
    await page.reload();
    await expect(button(page, "Upvoted " + name)).toBeDisabled();
    await entry.locator(".mw-row").click();
    await expect(button(visitor, "Enter studio")).toBeVisible();
    await expect(button(visitor, "Edit studio")).toHaveCount(0);
    expect(images).toEqual([]);
    await button(visitor, "Enter studio").click();
    await expect.poll(() => images).toEqual([200]);
    await expect(button(visitor, "Decorate")).toHaveCount(0);
    await button(visitor, "Leave studio").click();
    await visitor.keyboard.press("l");
    await page.locator(".mw-indoor .mw-row").click();
    await button(page, "Remove studio").click();
    await button(page, "Confirm removal").click();
    await expect(visitor.locator(".mw-week-count")).toBeVisible();
    await expect(entry).toHaveCount(0);
    slug = undefined;
  } finally {
    if (slug) await page.request.delete("/api/world/studios/" + slug, { data: {} });
    await visitor.close();
  }
});

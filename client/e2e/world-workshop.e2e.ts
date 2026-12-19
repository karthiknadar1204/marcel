import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function begin(page: Page) {
  await page.goto("/world");
  await expect(page.locator(".mw-brand i.is-online")).toBeVisible();
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill("https://example.org/observatory");
  await page.getByLabel("Studio name").fill("Observatory");
  await page.getByRole("button", { name: /Neon District/ }).click();
  await button(page, "Preview in world").click();
  await button(page, "Enter studio").click();
  await button(page, "Decorate").click();
}

test("a rebuild previews, cancels and applies in one undo step without overwriting a draft", async ({
  page,
}) => {
  await begin(page);
  const pieces = page.locator(".mw-floor [data-piece]");
  const preview = page.getByRole("button", { name: /Preview project design/ });
  await button(page, "Floor plan").click();
  await expect(pieces).toHaveCount(12);
  await button(page, "Layouts").click();
  await button(page, "Empty studio").click();
  await expect(page.getByText("Draft saved locally")).toBeVisible();
  await preview.click();
  await button(page, "Terracotta").click();
  await button(page, "Mirror layout").click();
  await expect(pieces).toHaveCount(12);
  await expect(pieces.first()).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(pieces).toHaveCount(0);
  await preview.click();
  await button(page, "Close preview").click();
  await expect(pieces).toHaveCount(0);
  await preview.click();
  await page.reload();
  await button(page, "Decorate").click();
  await expect(page.getByText("Draft restored")).toBeVisible();
  await expect(pieces).toHaveCount(0);
  await button(page, "Layouts").click();
  await preview.click();
  await button(page, "Twilight").click();
  await button(page, "Apply design").click();
  await expect(page.getByLabel("Furniture color")).toHaveValue("#63569c");
  await button(page, "Undo").click();
  await expect(pieces).toHaveCount(0);
  await button(page, "Redo").click();
  await expect(pieces).toHaveCount(12);
  await button(page, "Save layout").click();
  await expect(button(page, "Decorate")).toBeVisible();
});

test("a studio owner can attach a safe demo link, find it, save it and display it to visitors", async ({
  page,
}) => {
  await begin(page);
  const dialog = page.getByRole("dialog", { name: /exhibit/ });
  await button(page, "Note or link").click();
  await dialog.getByLabel("Note", { exact: true }).fill("  Demo   recording  ");
  await dialog.getByLabel("Link", { exact: true }).fill("javascript:alert(1)");
  await button(page, "Add exhibit").click();
  await expect(dialog.getByRole("alert")).toContainText("https://");
  const url = "https://video.example.org/watch?v=12";
  await dialog.getByLabel("Link", { exact: true }).fill(url);
  await button(page, "Add exhibit").click();
  await expect(dialog).toBeHidden();
  await button(page, "In room").click();
  await page.getByLabel("Search room").fill("recording");
  await expect(page.locator(".mw-inventory button")).toHaveCount(1);
  await page.getByLabel("Search room").fill("video.example");
  await expect(page.locator(".mw-inventory button")).toHaveCount(1);
  await button(page, "Note or link").click();
  await button(page, "Remove exhibit").click();
  await expect(page.locator(".mw-inventory button")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(page.locator(".mw-inventory button")).toHaveCount(1);
  await button(page, "Save layout").click();
  await expect(button(page, "Decorate")).toBeVisible();
  await page.reload();
  await expect(button(page, "Decorate")).toBeVisible();
  await page.locator(".mw-indoor .mw-row").filter({ hasText: "Observatory" }).click();
  const display = page.getByRole("region", { name: "On display" });
  await expect(display).toContainText("Demo recording");
  const link = display.getByRole("link", { name: "video.example.org" });
  await expect(link).toHaveAttribute("href", url);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

test("a floor-plan corner drag resizes in one undo step, including on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await begin(page);
  await button(page, "Floor plan").click();
  const grip = page.locator(".mw-floor [data-resize]");
  const start = await grip.boundingBox();
  if (!start) throw new Error("Missing resize grip");
  await grip.hover();
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 - 13, start.y + start.height / 2 - 5, { steps: 6 });
  await page.mouse.up();
  const size = page.getByLabel("Furniture size");
  const percent = Number(await size.inputValue());
  expect(percent).toBeLessThan(100);
  expect(percent).toBeGreaterThanOrEqual(50);
  await button(page, "Undo").click();
  await expect(size).toHaveValue("100");
  await button(page, "Redo").click();
  await expect(size).toHaveValue(String(percent));
  await button(page, "Save layout").click();
  await expect(button(page, "Decorate")).toBeVisible();
});

test("visitors can click an exhibit marker in another player's studio", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(
    process.env.WORLD_WEEKLY_TEST !== "1" || !process.env.WORLD_TEST_URL,
    "Requires an isolated World API with an open plot",
  );
  const host = crypto.randomUUID() + ".example.org";
  const visitor = await browser.newPage({
    baseURL,
    viewport: { width: 1280, height: 780 },
    reducedMotion: "reduce",
  });
  let slug: string | undefined;
  try {
    await page.goto("/world");
    await expect(page.locator(".mw-brand i.is-online")).toBeVisible();
    await button(page, "Add project").click();
    await page.getByLabel("Project link").fill(host);
    await page.getByLabel("Studio name").fill("Demo lab");
    await page.getByRole("button", { name: /Neon District/ }).click();
    const submission = page.waitForResponse(
      (response) => response.url().endsWith("/api/world/studios") && response.request().method() === "POST",
    );
    await button(page, "Publish studio").click();
    const result = await submission;
    expect(result.status()).toBe(201);
    slug = (await result.json()).studio.slug;
    await button(page, "Enter studio").click();
    await button(page, "Decorate").click();
    await button(page, "Note or link").click();
    await page.getByLabel("Note", { exact: true }).fill("Try our new demo");
    const url = "https://example.org/watch";
    await page.getByLabel("Link", { exact: true }).fill(url);
    await button(page, "Add exhibit").click();
    await button(page, "Save layout").click();
    await expect(button(page, "Decorate")).toBeVisible();

    await visitor.goto("/world/" + slug);
    await expect(visitor.locator(".mw-brand i.is-online")).toBeVisible();
    await button(visitor, "Enter studio").click();
    await expect(button(visitor, "Leave studio")).toBeVisible();
    await expect(button(visitor, "Decorate")).toHaveCount(0);
    await visitor.mouse.click(443, 245);
    const display = visitor.getByRole("region", { name: "On display" });
    await expect(display).toContainText("Try our new demo");
    await expect(display.getByRole("link")).toHaveAttribute("href", url);
    await expect(button(visitor, "Edit studio")).toHaveCount(0);
  } finally {
    await visitor.close();
    if (slug) {
      const removed = await page.request.delete("/api/world/studios/" + slug, { data: {} });
      expect(removed.ok()).toBe(true);
    }
  }
});

test("dragging an image onto a different piece selects it and undo removes the artwork", async ({ page }) => {
  await begin(page);
  const image = await page.locator(".mw-catalog").screenshot();
  await button(page, "Floor plan").click();
  const screen = page.locator(".mw-floor [data-kind=screen]");
  await screen.drop({ files: { name: "image.png", buffer: image, mimeType: "image/png" } });
  await expect(screen).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Remove image")).toBeVisible();
  await button(page, "Undo").click();
  await screen.click();
  await expect(button(page, "Add image")).toBeVisible();
});

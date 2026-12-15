import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const ready = async (page: Page) => {
  await expect(page.locator(".mw-scene")).toBeVisible();
  await expect(page.locator(".mw-brand i")).toHaveClass("is-online");
  await expect(page.locator(".mw-unavailable")).toHaveCount(0);
};

test("an avatar and an edited private project survive refresh", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Avatar").click();
  await page.getByLabel("Display name").fill("Mira");
  const photo = await page.locator(".mw-turntable").screenshot();
  await page
    .getByLabel("Choose a portrait")
    .setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: photo });
  await expect(button(page, "Remove photo")).toBeVisible();
  await button(page, "Save avatar").click();
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill("https://example.org/demo");
  await page.getByLabel("Studio name").fill("Ocean Studio");
  await button(page, "Preview in world").click();
  await page.locator(".mw-near .mw-row").click();
  await button(page, "Edit preview").click();
  await page.getByLabel("Description").fill("Underwater photography");
  await button(page, "Preview in world").click();
  await expect(page.locator(".mw-near")).toContainText("Private preview");
  await page.reload();
  await ready(page);
  await page.locator(".mw-near .mw-row").click();
  await expect(page.getByText("Underwater photography")).toBeVisible();
  await expect(button(page, "Sign in to publish")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "Avatar").click();
  await expect(page.getByLabel("Display name")).toHaveValue("Mira");
  await expect(button(page, "Remove photo")).toBeVisible();
});

test("gliding, camera switching, landing and saving a photo", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await page.keyboard.press("5");
  await expect(page.locator(".mw-dock")).toContainText("Glide");
  await page.keyboard.down("w");
  await expect(page.locator(".mw-speed")).toContainText(/[1-9]\d* km\/h/);
  await page.keyboard.up("w");
  await page.reload();
  await ready(page);
  await expect(page.locator(".mw-dock")).toContainText("Glide");
  await page.keyboard.press("f");
  await expect(button(page, "Switch camera")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("1");
  await expect(page.locator(".mw-speed")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.keyboard.press("p");
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^marcel-world-\d+\.png$/);
  expect(await file.failure()).toBeNull();
});

test("a project interior is restored after entering and reloading", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "World map").click();
  await page.locator(".mw-results .mw-row").filter({ hasNotText: "Private preview" }).first().click();
  await button(page, "Save project").click();
  await button(page, "Enter studio").click();
  await expect(button(page, "Leave studio")).toBeVisible();
  await page.reload();
  await ready(page);
  await page.locator(".mw-indoor .mw-row").click();
  await expect(button(page, "Unsave project")).toBeVisible();
  await expect(button(page, "Edit studio")).toHaveCount(0);
  await button(page, "Close").click();
  await button(page, "Leave studio").click();
  await expect(button(page, "World map")).toBeVisible();
});

test("two browsers see each other leave and rejoin on reconnect", async ({ page, browser, baseURL }) => {
  const other = await browser.newPage({ baseURL });
  try {
    await page.goto("/world");
    await ready(page);
    const players = page.locator(".mw-brand button");
    const initial = parseInt(await players.innerText());
    await other.goto("/world");
    await ready(other);
    await expect(players).toHaveText(initial + 1 + " online");
    await button(other, "World map").click();
    await other.locator(".mw-results .mw-row").first().click();
    await button(other, "Enter studio").click();
    await expect(players).toHaveText(initial + " online");
    await button(other, "Leave studio").click();
    await expect(players).toHaveText(initial + 1 + " online");
    await other.reload();
    await ready(other);
    await expect(players).toHaveText(initial + 1 + " online");
  } finally {
    await other.close();
  }
});

test("on a phone the movement stick, the race timer and the map stay accessible", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    await page.goto("/world");
    await ready(page);
    await expect(button(page, "Movement joystick")).toBeVisible();
    await button(page, "Play").tap();
    await page.getByText("Coastal circuit").tap();
    const timer = await page.locator(".mw-race").boundingBox();
    const map = await button(page, "World map").boundingBox();
    expect(timer!.y + timer!.height).toBeLessThan(map!.y);
    await button(page, "End race").tap();
    await button(page, "World map").tap();
    await button(page, "Places").tap();
    await page.getByText("Atelier", { exact: true }).tap();
    await page.locator(".mw-near").tap();
    await expect(page.getByLabel("Display name")).toBeVisible();
  } finally {
    await page.close();
  }
});

import { expect, test, type Page } from "@playwright/test";

const ready = async (page: Page) => {
  await expect(page.locator(".mw-brand i.is-online")).toBeVisible();
  await expect(page.locator(".mw-scene")).toBeVisible();
  await expect(page.locator(".mw-unavailable")).toHaveCount(0);
};

test("a street click walks around the fountain and the arrival location survives refresh", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => localStorage.setItem("marcel:world:camera", "isometric"));
  await page.goto("/world");
  await ready(page);
  const place = page.locator(".mw-place");
  await expect(place).toHaveText("Fountain Square");
  await page.locator(".mw-scene").click({ position: { x: 640, y: 266 } });
  await expect(place).toHaveText("Creative Quarter", { timeout: 25_000 });
  await page.reload();
  await ready(page);
  await expect(place).toHaveText("Creative Quarter");
});

test("a car can drive offshore, restore on water, recover and exit onto land", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".mw-game-group").getByText("Car jumps", { exact: true }).click();
  const exit = page.getByRole("button", { name: "Exit car" });
  const place = page.locator(".mw-place");
  await expect(exit).toBeVisible();
  await expect(place).toHaveText("Stunt park");
  const driveOffshore = async () => {
    await page.keyboard.down("s");
    await expect(place).toHaveText("Open water");
    await page.keyboard.up("s");
  };
  await driveOffshore();
  await page.reload();
  await ready(page);
  await expect(exit).toBeVisible();
  await expect(place).toHaveText("Open water");
  await page.keyboard.press("x");
  await expect(place).toHaveText("Stunt park");
  await expect(exit).toBeVisible();
  await expect(page.locator(".mw-speed")).toHaveText("0 km/h");
  await driveOffshore();
  await exit.click();
  await expect(exit).toHaveCount(0);
  await expect(place).toHaveText("Stunt park");
  await page.reload();
  await ready(page);
  await expect(exit).toHaveCount(0);
  await expect(place).toHaveText("Stunt park");
});

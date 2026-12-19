import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const openGame = (page: Page, name: string) =>
  page.locator(".mw-game-group").getByText(name, { exact: true }).click();

async function play(page: Page) {
  await expect(page.locator(".mw-scene")).toBeVisible();
  await expect(page.locator(".mw-unavailable")).toHaveCount(0);
  await button(page, "Play").click();
  await expect(page.locator(".mw-activities")).toBeVisible();
}

test("the typing race handles corrections and restores the personal record on refresh", async ({ page }) => {
  await page.goto("/world");
  await play(page);
  await openGame(page, "Typing race");
  const target = await page.locator(".mw-copy").innerText();
  const field = page.getByRole("textbox", { name: "Type the passage" });
  await field.press("z");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.press("Backspace");
  await field.pressSequentially(target, { delay: 43 });
  await expect(button(page, "Race again")).toBeVisible();
  const result = await page.locator(".mw-sprint p").innerText();
  expect(result).toMatch(/^Personal best · [1-9]\d* WPM$/);
  await page.reload();
  await play(page);
  await button(page, "Records").click();
  await button(page, "Typing").click();
  await expect(page.locator(".mw-record-personal strong")).toHaveText(result.split(" · ")[1]);
  await expect(page.locator(".mw-records")).toContainText("Personal bests from signed-in players");
});

test("a local board game ends on four discs and an AI turn plays automatically", async ({ page }) => {
  await page.goto("/world");
  await play(page);
  await openGame(page, "Four in a row");
  await button(page, "Column 3").click();
  await expect(page.locator('.mw-four [data-disc="2"]')).toHaveCount(1);
  await button(page, "Two players").click();
  for (const col of [1, 2, 1, 2, 1, 2, 1]) await button(page, "Column " + col).click();
  await expect(page.locator(".mw-round-status")).toContainText("Coral wins!");
  await expect(page.locator(".mw-four [data-win=true]")).toHaveCount(4);
  await button(page, "Play again").click();
  await expect(page.locator(".mw-four [data-disc='0']")).toHaveCount(42);
});

test("the harbour circuit advances with throttle, ends on demand, and returns to shore", async ({ page }) => {
  await page.goto("/world");
  await play(page);
  await openGame(page, "Harbour circuit");
  const race = page.locator(".mw-race");
  await expect(race).toContainText("Gate 1 / 11");
  await page.keyboard.down("w");
  await expect(race).toContainText("Gate 2 / 11");
  await page.keyboard.up("w");
  await button(page, "End race").click();
  await expect(race).toHaveCount(0);
  await button(page, "Go ashore").click();
  await expect(page.locator(".mw-speed")).toHaveCount(0);
});

test("a phone can travel to a star and switch from the project standings to each activity board", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 740 },
  });
  try {
    await page.goto("/world");
    await play(page);
    await button(page, "Collection").tap();
    await page.locator(".mw-stars").getByText("Fountain").tap();
    await page.keyboard.down("w");
    await expect(page.locator(".mw-toast")).toContainText("Fountain star collected");
    await page.keyboard.up("w");
    await page.reload();
    await play(page);
    await button(page, "Collection").tap();
    await expect(page.locator(".mw-collection")).toContainText("City stars · 1 of");
    await button(page, "Close").tap();
    await page.keyboard.press("l");
    await button(page, "Records").tap();
    for (const label of ["Coastal", "Harbour", "Flight", "Typing", "Stunts", "Fishing"]) {
      await button(page, label).tap();
      await expect(page.locator(".mw-records")).not.toContainText("Loading records");
      await expect(page.locator(".mw-records")).not.toContainText("unavailable");
      expect(await page.locator(".mw-panel").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await button(page, "Hall of Fame").tap();
    await expect(page.locator(".mw-hall-header")).toBeVisible();
  } finally {
    await page.close();
  }
});

import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
test.use({ launchOptions: { args: ["--disable-webgl"] } });
test("the directory still opens and saves projects", async ({ page }) => {
  await page.goto("/world");
  await expect(page.locator(".mw-map-panel")).toBeVisible();
  await page.locator(".mw-results .mw-row").first().click();
  const destination = page.getByRole("link", { name: "Visit website" });
  await expect(destination).toHaveAttribute("href", /^https:/);
  await button(page, "Save project").click();
  await button(page, "Close").click();
  await button(page, "Browse projects").click();
  await button(page, "Saved").click();
  await expect(page.locator(".mw-results .mw-row")).toHaveCount(1);
});

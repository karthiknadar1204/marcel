import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("companions persist, and invitees share reactions only in the same studio", async ({page, browser, baseURL}) => {
  const visitor = await browser.newPage({baseURL});
  try {
    await page.goto("/world/pick-bun?enter=1");
    await expect(page.locator(".mw-indoor")).toContainText("Bun");
    await button(page, "Avatar").click();
    await page.getByLabel("Display name").fill("Paperplane");
    await button(page, "Mint").click();
    await button(page, "Save avatar").click();
    await page.reload();
    await button(page, "Avatar").click();
    await expect(button(page, "Mint")).toHaveAttribute("aria-pressed","true");
    await button(page, "Close").click();
    await visitor.goto("/world/pick-bun?enter=1");
    await expect(visitor.locator(".mw-indoor")).toContainText("Bun");
    await button(visitor, "Online players").click();
    await expect(visitor.getByText("Paperplane")).toBeVisible();
    await button(visitor, "Close").click();
    await button(page, "Emotes").click();
    await button(page, "Applaud").click();
    await expect(visitor.locator(".mw-bubble")).toContainText("👏");
    await button(visitor, "Online players").click();
    const partner = visitor.locator(".mw-row").filter({hasText:"Paperplane"});
    await partner.getByText("Mute", {exact:true}).click();
    await button(page, "Chat").click();
    await button(page, "Celebrate").click();
    await button(visitor, "Open chat").click();
    await expect(visitor.locator(".mw-chat")).toBeEmpty();
    await button(visitor, "Close").click();
    await button(visitor, "Online players").click();
    await partner.getByText("Unmute").click();
    await button(visitor, "Open chat").click();
    await button(page, "Wave hello").click();
    await expect(visitor.locator(".mw-chat")).toContainText("👋");
    await button(visitor, "Close").click();
    await button(visitor, "Leave studio").click();
    await button(visitor, "Chat").click();
    await expect(visitor.locator(".mw-chat")).toBeEmpty();
  } finally {
    await visitor.close();
  }
});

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

import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function studio(page: Page) {
  await page.goto("/world");
  await expect(page.locator(".mw-brand i")).toHaveClass("is-online");
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill("https://example.org/studio-art");
  await page.getByLabel("Studio name").fill("Estuary");
  await button(page, "Preview in world").click();
  await button(page, "Enter studio").click();
  await button(page, "Decorate").click();
  await button(page, "Layouts").click();
  await button(page, "Empty studio").click();
  await button(page, "Furniture").click();
}

test("studio artwork and style changes survive draft recovery, undo and saving", async ({ page }) => {
  await studio(page);
  const artwork = await page.locator(".mw-catalog").screenshot();
  await button(page, "Add framed poster").click();
  await page.getByLabel("Furniture color").fill("#125f43");
  await page.getByLabel("Furniture size").fill("80");
  await button(page, "Rotate").click();
  const input = page.getByLabel("Choose artwork");
  await input.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("bad image") });
  await expect(page.locator(".mw-furnish [role=alert]")).toContainText("Unable to open");
  await input.setInputFiles({ name: "art.png", mimeType: "image/png", buffer: artwork });
  await expect(button(page, "Remove image")).toBeVisible();
  await button(page, "Remove image").click();
  await expect(button(page, "Add image")).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Remove image")).toBeVisible();
  await expect(page.getByText("Draft saved locally")).toBeVisible();
  await page.reload();
  await button(page, "Decorate").click();
  await expect(page.getByText("Draft restored")).toBeVisible();
  await expect(page.getByLabel("Furniture color")).toHaveValue("#125f43");
  await expect(page.getByLabel("Furniture size")).toHaveValue("80");
  await expect(button(page, "Remove image")).toBeVisible();
  await button(page, "Duplicate piece").click();
  await button(page, "Floor plan").click();
  await expect(page.locator(".mw-floor [data-kind=poster]")).toHaveCount(2);
  await button(page, "3D view").click();
  await button(page, "Save layout").click();
  await expect(button(page, "Decorate")).toBeVisible();
  await page.reload();
  await button(page, "Decorate").click();
  await expect(button(page, "Save layout")).toBeDisabled();
  await expect(button(page, "Remove image")).toBeVisible();
  await button(page, "Floor plan").click();
  await expect(page.locator(".mw-floor [data-kind=poster]")).toHaveCount(2);
});

test("furniture can be dragged from the catalog onto the plan and explicitly discarded", async ({ page }) => {
  await studio(page);
  await button(page, "Floor plan").click();
  const floor = page.getByLabel("Studio floor plan");
  const bounds = await floor.boundingBox();
  if (!bounds) throw new Error("Missing floor plan");
  await button(page, "Add plant").dragTo(floor, {
    targetPosition: { x: bounds.width * 0.25, y: bounds.height * 0.25 },
  });
  await expect(floor.locator("button")).toHaveCount(1);
  await expect(page.getByText("Draft saved locally")).toBeVisible();
  await button(page, "Close without saving").click();
  await button(page, "Decorate").click();
  await expect(button(page, "Save layout")).toBeDisabled();
  await expect(page.getByText("Draft restored")).toHaveCount(0);
});

test("Escape during a drag restores the furniture and keeps earlier changes", async ({ page }) => {
  await studio(page);
  await button(page, "Add plant").click();
  await button(page, "Floor plan").click();
  const floor = page.getByLabel("Studio floor plan");
  const plant = floor.locator("[data-kind=plant]");
  const before = await plant.getAttribute("style");
  const bounds = await floor.boundingBox();
  if (!bounds) throw new Error("Missing floor plan");
  await plant.hover();
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 4, bounds.y + bounds.height / 4, { steps: 6 });
  await expect(plant).not.toHaveAttribute("style", before!);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(plant).toHaveAttribute("style", before!);
  await expect(button(page, "Save layout")).toBeEnabled();
  await button(page, "Undo").click();
  await expect(plant).toHaveCount(0);
});

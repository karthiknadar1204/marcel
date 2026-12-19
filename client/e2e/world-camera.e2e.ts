import { test, expect } from "@playwright/test";

for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
  test("selecting a view and returning after refresh at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/world");
    const camera = page.getByRole("button", { name: "Switch camera" });
    const view = page.getByRole("group", { name: "Camera views" });
    await camera.click();
    await expect(view).toBeInViewport({ ratio: 1 });
    await expect(view.getByText("Third person")).toHaveAttribute("aria-pressed", "true");
    await expect(view.getByText("Follow")).toHaveAttribute("aria-pressed", "true");
    await view.getByText("Free").click();
    await expect(view.getByText("Free")).toHaveAttribute("aria-pressed", "true");
    await view.getByText("Isometric").click();
    await expect(view).toHaveCount(0);
    await page.keyboard.press("f");
    await expect(camera).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("f");
    await expect(camera).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await camera.click();
    await expect(view.getByText("Isometric")).toHaveAttribute("aria-pressed", "true");
    await expect(view.getByText("Free")).toHaveAttribute("aria-pressed", "true");
    await view.getByText("Follow").click();
    await expect(view.getByText("Follow")).toHaveAttribute("aria-pressed", "true");
    await view.getByLabel("Zoom in").click();
    await view.getByLabel("Zoom out").click();
    await view.getByText("Reset view").click();
    await page.keyboard.press("Escape");
    await expect(view).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("z");
    await camera.click();
    await expect(view.getByText("Third person")).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await camera.click();
    await expect(view.getByText("Third person")).toHaveAttribute("aria-pressed", "true");
    await expect(view.getByText("Follow")).toHaveAttribute("aria-pressed", "true");
  });
}

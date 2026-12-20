import { expect, test } from "@playwright/test";

for (const width of [375, 1440]) {
  test(`landing navigation works at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const blog = nav.getByRole("link", { name: "Blog" });
    await expect(blog).toBeInViewport({ ratio: 1 });
    await expect(blog).toHaveAttribute("href", "https://github.com/karthiknadar1204/blog/tree/main/posts");
    await expect(blog).toHaveAttribute("target", "_blank");
    await nav.getByRole("link", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to Marcel" })).toBeVisible();
  });
}

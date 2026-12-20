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

  test(`policies are public from home and sign-in at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    for (const [label, path] of [["Privacy Policy", "/privacy"], ["Terms of Service", "/terms"]]) {
      await page.goto("/");
      await page.getByRole("contentinfo").getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(path);
      expect((await page.reload())?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
      await expect(page.getByRole("article").locator('a[href^="mailto:"]')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.getByRole("link", { name: "Sign in" }).click();
      await expect(page.getByRole("link", { name: label })).toHaveAttribute("href", path);
    }
  });
}

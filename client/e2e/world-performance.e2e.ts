import { expect, test, type Page } from "@playwright/test";

async function measure(page: Page, scene: string) {
  const result = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>(".mw-scene")!;
    const gl = canvas.getContext("webgl2")!;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    const frames: number[] = [];
    const next = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    let now = await next();
    const start = now;
    while (now - start < 3000) {
      const last = now;
      now = await next();
      frames.push(now - last);
    }
    frames.sort((a, b) => a - b);
    const percentile = (p: number) => Math.round(frames[Math.floor(p * frames.length)] * 10) / 10;
    return {
      renderer,
      size: [canvas.width, canvas.height],
      fps: Math.round((1000 * frames.length) / (now - start)),
      p50: percentile(0.5),
      p95: percentile(0.95),
      over50ms: frames.filter((time) => time > 50).length,
      contextLost: gl.isContextLost(),
    };
  });
  console.log(scene, JSON.stringify(result));
  expect(result.contextLost).toBe(false);
  expect(result.fps).toBeGreaterThan(0);
  return result;
}

test("measure frame intervals at the plaza and on the road", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/world");
  await expect(page.locator(".mw-brand i.is-online")).toBeVisible();
  await expect(page.locator(".mw-scene")).toBeVisible();
  const warmup = await measure(page, "warmup");
  const plaza = await measure(page, "plaza");
  await page.keyboard.press("3");
  await expect(page.getByRole("button", { name: "Exit car" })).toBeVisible();
  await page.keyboard.down("w");
  await expect(page.locator(".mw-speed")).toContainText(/[1-9]\d* km\/h/);
  const drive = await measure(page, "drive");
  await page.keyboard.up("w");
  await testInfo.attach("frame-times.json", {
    body: JSON.stringify({ warmup, plaza, drive }),
    contentType: "application/json",
  });
});

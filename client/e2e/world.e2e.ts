import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const ready = async (page: Page) => {
  await expect(page.locator(".mw-scene")).toBeVisible();
  await expect(page.locator(".mw-brand i")).toHaveClass("is-online");
  await expect(page.locator(".mw-unavailable")).toHaveCount(0);
};

test("an avatar and an edited private project survive refresh", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Avatar").click();
  await page.getByLabel("Display name").fill("Mira");
  const photo = await page.locator(".mw-turntable").screenshot();
  await page
    .getByLabel("Choose a portrait")
    .setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: photo });
  await expect(button(page, "Remove photo")).toBeVisible();
  await button(page, "Save avatar").click();
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill("https://example.org/demo");
  await page.getByLabel("Studio name").fill("Ocean Studio");
  await button(page, "Preview in world").click();
  await page.locator(".mw-near .mw-row").click();
  await button(page, "Edit preview").click();
  await page.getByLabel("Description").fill("Underwater photography");
  await button(page, "Preview in world").click();
  await expect(page.locator(".mw-near")).toContainText("Private preview");
  await page.reload();
  await ready(page);
  await page.locator(".mw-near .mw-row").click();
  await expect(page.getByText("Underwater photography")).toBeVisible();
  await expect(button(page, "Edit preview")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "Avatar").click();
  await expect(page.getByLabel("Display name")).toHaveValue("Mira");
  await expect(button(page, "Remove photo")).toBeVisible();
});

test("gliding, camera switching, landing and saving a photo", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await page.keyboard.press("5");
  await expect(page.locator(".mw-dock")).toContainText("Glide");
  await page.keyboard.down("w");
  await expect(page.locator(".mw-speed")).toContainText(/[1-9]\d* km\/h/);
  await page.keyboard.up("w");
  await page.reload();
  await ready(page);
  await expect(page.locator(".mw-dock")).toContainText("Glide");
  await page.keyboard.press("f");
  await expect(button(page, "Switch camera")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("1");
  await expect(page.locator(".mw-speed")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.keyboard.press("p");
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^marcel-world-\d+\.png$/);
  expect(await file.failure()).toBeNull();
});

test("a project interior is restored after entering and reloading", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "World map").click();
  await page.locator(".mw-results .mw-row").filter({ hasNotText: "Private preview" }).first().click();
  await button(page, "Save project").click();
  await button(page, "Enter studio").click();
  await expect(button(page, "Leave studio")).toBeVisible();
  await page.reload();
  await ready(page);
  await page.locator(".mw-indoor .mw-row").click();
  await expect(button(page, "Unsave project")).toBeVisible();
  await expect(button(page, "Edit studio")).toHaveCount(0);
  await button(page, "Close").click();
  await button(page, "Leave studio").click();
  await expect(button(page, "World map")).toBeVisible();
});

test("two browsers see each other leave and rejoin on reconnect", async ({ page, browser, baseURL }) => {
  const other = await browser.newPage({ baseURL });
  try {
    await page.goto("/world");
    await ready(page);
    const players = page.locator(".mw-brand button");
    const initial = parseInt(await players.innerText());
    await other.goto("/world");
    await ready(other);
    await expect(players).toHaveText(initial + 1 + " online");
    await button(other, "World map").click();
    await other.locator(".mw-results .mw-row").first().click();
    await button(other, "Enter studio").click();
    await expect(players).toHaveText(initial + " online");
    await button(other, "Leave studio").click();
    await expect(players).toHaveText(initial + 1 + " online");
    await other.reload();
    await ready(other);
    await expect(players).toHaveText(initial + 1 + " online");
  } finally {
    await other.close();
  }
});

test("on a phone the movement stick, the race timer and the map stay accessible", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    await page.goto("/world");
    await ready(page);
    await expect(button(page, "Movement joystick")).toBeVisible();
    await button(page, "Play").tap();
    await page.getByText("Coastal circuit").tap();
    const timer = await page.locator(".mw-race").boundingBox();
    const map = await button(page, "World map").boundingBox();
    expect(timer!.y + timer!.height).toBeLessThan(map!.y);
    await button(page, "End race").tap();
    await button(page, "World map").tap();
    await button(page, "Places").tap();
    await page.getByText("Atelier", { exact: true }).tap();
    await page.locator(".mw-near").tap();
    await expect(page.getByLabel("Display name")).toBeVisible();
  } finally {
    await page.close();
  }
});

test("exiting a moving car resets its camera, controls and saved ride", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await page.keyboard.press("3");
  await page.keyboard.press("f");
  await expect(button(page, "Switch camera")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.down("w");
  await expect(page.locator(".mw-speed")).toContainText(/[1-9]\d* km\/h/);
  await page.keyboard.press("e");
  await page.keyboard.up("w");
  await expect(button(page, "Exit car")).toHaveCount(0);
  await expect(button(page, "Switch camera")).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("3");
  await button(page, "Exit car").click();
  await expect(page.locator(".mw-speed")).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(page.locator(".mw-dock")).toContainText("Rides");
  await expect(page.locator(".mw-speed")).toHaveCount(0);
});

test("explore projects opens a studio and can continue to the next published project", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Explore projects").click();
  const list = page.locator(".mw-results .mw-row").filter({ hasNotText: "Private preview" });
  await list.first().click();
  const url = await page.getByRole("link", { name: "Visit website" }).getAttribute("href");
  await button(page, "Enter studio").click();
  const link = page.getByRole("link", { name: "Visit site", exact: true });
  await expect(link).toHaveAttribute("href", url!);
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const title = await page.locator(".mw-indoor .mw-row").innerText();
  await button(page, "Next project").click();
  await expect(page.locator(".mw-indoor .mw-row")).not.toHaveText(title);
  const next = await link.getAttribute("href");
  await page.reload();
  await ready(page);
  await expect(link).toHaveAttribute("href", next!);
  await button(page, "Leave studio").click();
  await expect(button(page, "Enter studio")).toBeVisible();
});

test("a flight starts at the airport, restores at altitude and returns to walking", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Play").click();
  await page.locator(".mw-body").getByText("Marcel Airport").click();
  await button(page, "Fly plane").click();
  await page.keyboard.down("w");
  await expect(page.locator(".mw-speed")).toContainText(/· [1-9]\d m$/);
  await page.keyboard.up("w");
  await page.reload();
  await ready(page);
  await expect(button(page, "Exit plane")).toBeVisible();
  await expect(page.locator(".mw-speed")).toContainText(/· [1-9]\d m$/);
  await page.keyboard.press("7");
  await page.keyboard.down("q");
  await expect(page.locator(".mw-speed")).toContainText(/· [1-9]\d m$/);
  await page.keyboard.up("q");
  await page.keyboard.down("c");
  await expect(page.locator(".mw-speed")).toContainText("· 0 m");
  await page.keyboard.up("c");
  await button(page, "Exit helicopter").click();
  await expect(page.locator(".mw-speed")).toHaveCount(0);
  await expect(page.locator(".mw-near")).toContainText("Helipad");
});

test("the stunt park launches the player and surf tricks persist across refresh", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Play").click();
  await page.locator(".mw-body").getByText("Stunt park").click();
  await page.keyboard.down("w");
  await expect(page.locator(".mw-toast")).toContainText("Ramp jump");
  await page.keyboard.up("w");
  await page.keyboard.press("8");
  await expect(button(page, "Go ashore")).toBeVisible();
  await page.keyboard.press("Space", { delay: 140 });
  await page.keyboard.press("Space", { delay: 60 });
  await expect(page.locator(".mw-toast")).toContainText("Front flip");
  await button(page, "Go ashore").click();
  await page.reload();
  await ready(page);
  await button(page, "Play").click();
  await expect(page.locator(".mw-body")).toContainText("Best trick");
});

test("mouse look turns without dragging and releases the cursor for menus", async ({ page }) => {
  await page.setViewportSize({ width: 1390, height: 835 });
  await page.goto("/world");
  await ready(page);
  const heading = page.locator('.mw-radar g[transform*="rotate"]');
  const start = await heading.getAttribute("transform");
  const aim = page.locator(".mw-aim");
  const locked = () => page.evaluate(() => document.pointerLockElement === document.querySelector(".mw-scene"));
  await page.mouse.click(565, 570);
  await expect(aim).toBeVisible();
  await expect.poll(locked).toBe(true);
  await page.mouse.move(800, 460, { steps: 12 });
  await expect(heading).not.toHaveAttribute("transform", start!);
  await page.keyboard.press("Escape");
  await expect.poll(locked).toBe(false);
  await expect(aim).toHaveCount(0);
  await expect(page.locator(".mw-panel")).toHaveCount(0);
  await page.keyboard.press("x");
  await expect.poll(locked).toBe(true);
  await page.keyboard.press("f");
  await expect(button(page, "Switch camera")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("m");
  await expect(page.locator(".mw-map-panel")).toBeVisible();
  await expect.poll(locked).toBe(false);
});

test("the centre dot selects a studio and entering it releases mouse look", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Explore projects").click();
  await page.locator(".mw-results .mw-row").first().click();
  const name = await page.locator(".mw-sign").innerText();
  await button(page, "Go to studio").click();
  await page.keyboard.press("x");
  await expect(page.locator(".mw-aim")).toBeVisible();
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator(".mw-sign")).toHaveText(name);
  await expect(page.locator(".mw-aim")).toHaveCount(0);
  await button(page, "Close").click();
  await page.keyboard.press("x");
  await expect(page.locator(".mw-aim")).toBeVisible();
  await page.keyboard.press("e");
  await expect(button(page, "Leave studio")).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(false);
});

test("a city pin and the display inside its studio both open the project", async ({ page }) => {
  await page.setViewportSize({ width: 1390, height: 835 });
  await page.goto("/world");
  await ready(page);
  const canvas = page.locator(".mw-scene");
  const pin = { x: 422, y: 237 };
  await canvas.hover({ position: pin });
  await expect(canvas).toHaveCSS("cursor", "pointer");
  await canvas.click({ position: pin });
  const project = await page.locator(".mw-sign").innerText();
  await button(page, "Go to studio").click();
  await expect(button(page, "Enter studio")).toBeVisible();
  await page.keyboard.press("e");
  await expect(button(page, "Leave studio")).toBeVisible();
  await canvas.click({ position: { x: 695, y: 216 } });
  await expect(page.locator(".mw-sign")).toHaveText(project);
});

test("take a street car, park it, return to the same model and resume driving", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  const take = button(page, "Take car");
  await page.keyboard.down("s");
  await expect(take).toContainText("Sunset Sprint");
  await page.keyboard.up("s");
  await page.keyboard.press("e");
  await expect(button(page, "Exit car")).toBeVisible();
  await button(page, "Exit car").click();
  await expect(take).toContainText("Sunset Sprint");
  await take.click();
  await expect(button(page, "Exit car")).toBeVisible();
  await page.reload();
  await ready(page);
  await page.keyboard.press("e");
  await expect(take).toContainText("Sunset Sprint");
});

test("walk through a studio doorway, bookmark the project, and walk back out", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  await button(page, "Explore projects").click();
  await page.locator(".mw-results").getByText("Three.js").click();
  await button(page, "Go to studio").click();
  await expect(button(page, "Enter studio")).toBeVisible();
  await page.keyboard.down("w");
  await expect(button(page, "Leave studio")).toBeVisible();
  await page.keyboard.up("w");
  await button(page, "Save project").click();
  await expect(button(page, "Unsave project")).toBeVisible();
  await page.keyboard.down("s");
  await expect(button(page, "Enter studio")).toBeVisible();
  await page.keyboard.up("s");
  await button(page, "Explore projects").click();
  await button(page, "Saved").click();
  await expect(page.locator(".mw-results")).toContainText("Three.js");
});

test("neighbourhood selection, 3D dragging, furniture search and undo persist in a private studio", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1390, height: 835 });
  await page.goto("/world");
  await ready(page);
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill("https://example.org/orbit");
  await page.getByLabel("Studio name").fill("Orbit Space");
  const area = page.getByRole("button", { name: /Creative Quarter/ });
  await area.click();
  await expect(area).toHaveAttribute("aria-pressed", "true");
  await button(page, "Preview in world").click();
  await button(page, "Enter studio").click();
  await button(page, "Decorate").click();
  await expect(page.getByLabel("3D studio editor")).toBeVisible();
  await button(page, "Layouts").click();
  await button(page, "Arcade lounge").click();
  await expect(button(page, "Arcade lounge")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Undo").click();
  const floor = page.locator(".mw-floor button");
  const positions = () => floor.evaluateAll((items) => items.map((x) => x.getAttribute("style")));
  await button(page, "Floor plan").click();
  const before = await positions();
  await button(page, "Furniture").click();
  await page.mouse.move(322, 617);
  await page.mouse.down();
  await page.mouse.move(464, 573, { steps: 16 });
  await page.mouse.up();
  await button(page, "Floor plan").click();
  expect(await positions()).not.toEqual(before);
  await button(page, "Undo").click();
  expect(await positions()).toEqual(before);
  await button(page, "Redo").click();
  await button(page, "Furniture").click();
  await page.getByLabel("Search furniture").fill("arcade");
  await expect(page.locator(".mw-catalog-grid button")).toHaveCount(1);
  await expect(page.locator(".mw-catalog-name")).toBeVisible();
  await button(page, "Add arcade cabinet").click();
  await button(page, "Floor plan").click();
  await expect(floor).toHaveCount(before.length + 1);
  const layout = await positions();
  await button(page, "Save layout").click();
  await expect(button(page, "Decorate")).toBeVisible();
  await page.reload();
  await ready(page);
  await button(page, "Decorate").click();
  await button(page, "Floor plan").click();
  expect(await positions()).toEqual(layout);
});

test("regional map destinations and the last location survive fast travel and refresh", async ({ page }) => {
  await page.goto("/world");
  await ready(page);
  for (const name of ["Pine Harbor", "Copper Canyon", "Sunset Keys", "Wind Point", "Sail Rock", "Downtown"]) {
    await button(page, "World map").click();
    await button(page, "Places").click();
    await button(page, name).click();
    await expect(page.locator(".mw-location")).toContainText(name);
  }
  await page.reload();
  await ready(page);
  await expect(page.locator(".mw-location")).toContainText("Downtown");
});

test("the studio editor keeps the save button accessible on phones in both orientations", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/world");
  await ready(page);
  await button(page, "Add project").click();
  await page.getByLabel("Project link").fill("https://example.org/gallery");
  await page.getByLabel("Studio name").fill("The Gallery");
  await button(page, "Preview in world").click();
  await button(page, "Enter studio").click();
  await button(page, "Decorate").click();
  await button(page, "Layouts").click();
  await button(page, "Gallery").click();
  const save = button(page, "Save layout");
  for (const [width, height] of [
    [320, 720],
    [568, 320],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(save).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Close without saving")).toBeInViewport({ ratio: 1 });
  }
  await save.click();
  await expect(button(page, "Leave studio")).toBeVisible();
});

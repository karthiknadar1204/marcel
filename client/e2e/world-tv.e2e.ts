import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", {name, exact:true});

test("TV follows outdoor players without spawning an avatar or overwriting a save", async ({browser, page, baseURL}) => {
  await page.goto("/world");
  await expect(page.locator(".mw-brand i.is-online")).toBeVisible();
  await button(page, "Avatar").click();
  await page.getByLabel("Display name").fill("Cinema visitor");
  await button(page, "Save avatar").click();
  const count = await button(page, "Online players").innerText();
  const tv = await browser.newPage({baseURL, reducedMotion:"reduce", viewport:{width:375, height:760}});
  try {
    await tv.goto("/world/tv");
    await expect(button(tv, "Resume tour")).toBeVisible();
    await button(tv, "Choose a scene").click();
    await tv.getByText("Player · Cinema visitor").click();
    await expect(tv.getByRole("heading", {level:1})).toHaveText("Cinema visitor");
    await expect(button(page, "Online players")).toHaveText(count);
    await button(page,"Explore projects").click();
    await page.locator(".mw-results .mw-row").first().click();
    await button(page,"Enter studio").click();
    await expect(tv.getByRole("heading", {level:1})).toHaveText("Fountain Square");
    await button(tv,"Next scene").click();
    await expect(tv.getByText("Explore project")).toBeVisible();
    await button(tv, "Next scene").click();
    await expect(tv.getByRole("heading", {level:1})).toHaveText("Banner flight");
    await button(tv,"Dusk").click();
    await expect(button(tv,"Dusk")).toHaveAttribute("aria-pressed","true");
    await button(tv,"City radio").click();
    await button(tv,"Resume tour").click();
    await expect(button(tv,"Hold scene")).toBeVisible();
    expect(await tv.evaluate(() => localStorage.getItem("marcel:world:2:guest"))).toBeNull();
  } finally {
    await tv.close();
  }
});

test("graphics quality and volume preferences survive refresh", async ({page}) => {
  await page.goto("/world");
  await button(page,"Menu").click();
  await button(page,"Battery saver").click();
  await page.getByText("City radio").click();
  await page.getByRole("slider").press("ArrowLeft");
  await expect(page.getByRole("slider")).toHaveValue("64");
  await page.reload();
  await button(page,"Menu").click();
  await expect(button(page,"Battery saver")).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("slider")).toHaveValue("64");
});

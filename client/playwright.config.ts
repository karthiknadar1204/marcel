import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: process.env.WORLD_TEST_URL ?? "http://localhost:3000",
    channel: process.env.WORLD_BROWSER_CHANNEL ?? "chrome",
    launchOptions: { args: ["--enable-webgl", "--enable-unsafe-swiftshader"] },
  },
});

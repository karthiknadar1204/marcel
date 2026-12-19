import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: process.env.MARCEL_TEST_ORIGIN ?? "http://localhost:3000",
    channel: process.env.MARCEL_BROWSER_CHANNEL ?? "chrome",
  },
});

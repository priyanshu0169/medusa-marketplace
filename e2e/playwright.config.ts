import { defineConfig } from "@playwright/test"

// Uses the locally installed Microsoft Edge (no Playwright browser download).
// Set PW_CHANNEL=chrome to use Google Chrome instead.
export default defineConfig({
  testDir: ".",
  timeout: 900_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    channel: process.env.PW_CHANNEL ?? "msedge",
    viewport: { width: 1360, height: 900 },
    baseURL: process.env.STOREFRONT_URL ?? "http://localhost:8000",
  },
})

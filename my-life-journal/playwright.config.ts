import { defineConfig, devices } from "@playwright/test";
const base = { timezoneId: "Asia/Manila", permissions: ["clipboard-read", "clipboard-write"] };
/** Needs the local Supabase stack and a production build. See README, "Tests". */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  workers: 3,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  webServer: { command: "npm start", url: "http://localhost:3000/login", reuseExistingServer: true },
  projects: [
    { name: "mobile", testIgnore: /desktop/, use: { ...devices["Pixel 7"], ...base } },
    { name: "tablet", testMatch: /journey|a11y/, use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true, ...base } },
    { name: "desktop", testMatch: /journey|a11y|desktop/, use: { ...devices["Desktop Chrome"], channel: "chromium", viewport: { width: 1366, height: 860 }, ...base } },
  ],
});

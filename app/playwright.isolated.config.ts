import { defineConfig } from "@playwright/test";

/**
 * Isolated run configuration: serves this checkout on its own port (5207)
 * with `reuseExistingServer: false`, so evidence runs never pick up a stale
 * Vite server on the default port 5199 (a past source of module-desync test
 * failures). Viewport mirrors playwright.config.ts so visual baselines
 * compare like-for-like.
 *
 *   npx playwright test --config playwright.isolated.config.ts
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5207",
    headless: true,
    viewport: { width: 1400, height: 900 },
  },
  webServer: {
    command: "npm run dev -- --port 5207",
    url: "http://127.0.0.1:5207",
    reuseExistingServer: false,
    timeout: 30_000,
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});

import { defineConfig, devices } from '@playwright/test';

// E2E gegen einen Produktions-Build (Service Worker nur dort aktiv).
// build:e2e = normaler Build + window.__storage als Test-Zugang.
export default defineConfig({
  testDir: 'e2e',
  // Nacheinander: Playwright-WebKit teilt OPFS zwischen allen Kontexten (siehe e2e/fixtures.ts)
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run build:e2e && npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

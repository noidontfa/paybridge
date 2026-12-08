import { defineConfig, devices } from '@playwright/test';
import { API_PORT, API_URL, CHECKOUT_PORT, CHECKOUT_URL, SHOP_PORT, SHOP_URL } from './e2e/env.js';

// End to end through the sample shop: the real API (migrated and seeded
// database of its own, Redis from docker compose, Webhook worker running), the
// built checkout app (`pnpm --filter @paybridge/checkout build` first) and the
// shop on http://localhost:5175, where the seed's shop Webhook Endpoint points.
// PLAYWRIGHT_CHANNEL=chrome uses the installed Chrome instead of Playwright's.

export default defineConfig({
  testDir: './e2e',
  // Both tests pay as demo-user-1 against one shop; run them one at a time.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: SHOP_URL,
    trace: 'on-first-retry',
    ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm exec tsx e2e/start-api.ts',
      url: `${API_URL}/api/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      command: 'pnpm --filter @paybridge/checkout start',
      url: `${CHECKOUT_URL}/healthz`,
      timeout: 30_000,
      reuseExistingServer: false,
      env: {
        PORT: String(CHECKOUT_PORT),
        CHECKOUT_PUBLIC_URL: CHECKOUT_URL,
        PAYBRIDGE_API_URL: `http://localhost:${API_PORT}`,
      },
    },
    {
      command: 'pnpm exec tsx src/main.ts',
      url: `${SHOP_URL}/`,
      timeout: 30_000,
      reuseExistingServer: false,
      env: {
        PORT: String(SHOP_PORT),
        PAYBRIDGE_API_URL: API_URL,
        CHECKOUT_URL,
      },
    },
  ],
});

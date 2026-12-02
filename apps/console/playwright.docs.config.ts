import { defineConfig } from '@playwright/test';

/**
 * Regenerates the docs screenshots (`pnpm docs:screenshots`). Run by hand, never
 * in CI: it is not under `e2e/`. Mock mode only, so images hold sample data.
 */
const port = Number(process.env.PLAYWRIGHT_DOCS_PORT ?? 3300);

export default defineConfig({
  testDir: './docs-screenshots',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `pnpm exec next dev -p ${port}`,
    timeout: 120_000,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    env: { CONSOLE_API_MOCKS: 'true', CONSOLE_API_BASE_URL: 'http://api.test:3000' },
  },
});

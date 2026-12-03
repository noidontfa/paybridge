import { defineConfig } from '@playwright/test';

/**
 * Regenerates the docs screenshots (`pnpm docs:screenshots`). Run by hand, never
 * in CI: `playwright.config.ts` ignores this folder. Mock mode only, so images hold sample data.
 */
const port = Number(process.env.PLAYWRIGHT_DOCS_PORT ?? 3300);

export default defineConfig({
  testDir: '.',
  globalSetup: '../global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `pnpm exec next dev -p ${port}`,
    cwd: '../..',
    timeout: 120_000,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    env: { CONSOLE_API_MOCKS: 'true', CONSOLE_API_BASE_URL: 'http://api.test:3000', NEXT_DIST_DIR: '.next-docs', NEXT_PUBLIC_PAYBRIDGE_MCP_URL: 'http://localhost:9997/mcp', NEXT_PUBLIC_PAYBRIDGE_API_URL: 'http://localhost:9999' },
  },
});

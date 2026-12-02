import { defineConfig } from 'vitest/config';

// Unit tests of the pure pieces (signature check, Webhook store, config).
// The whole flow through real pages is covered by Playwright (e2e/).
export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});

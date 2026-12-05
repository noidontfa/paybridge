import { defineConfig } from 'vitest/config';

// Unit tests of the pure pieces, and HTTP tests of the built app (`pnpm build`
// first). Browser behaviour is covered end to end by Playwright (e2e/).
export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});

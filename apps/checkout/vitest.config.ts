import { defineConfig } from 'vitest/config';

// Unit tests of the pure pieces, and HTTP tests of the built app (`pnpm build`
// first). Browser behaviour is covered end to end by Playwright (e2e/).
export default defineConfig({
  // The shared components ship as TSX source, whose own config leaves JSX as written.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});

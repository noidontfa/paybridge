import { defineConfig } from 'vitest/config';

// The app as a black box: each test boots it in-process, connects real
// WebSocket clients and publishes on the real Redis of docker compose
// (REDIS_URL replaces it). Every booted app gets its own channel, so runs
// sharing one Redis do not hear each other.
export default defineConfig({
  test: {
    globals: true,
    include: ['test/**/*.int-spec.ts'],
    env: { NODE_ENV: 'test' },
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});

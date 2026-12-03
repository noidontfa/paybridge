import { defineConfig } from 'vitest/config';

// The server through the MCP protocol, with a stand-in HTTP API. Its tools are
// tested against the real agent routes in apps/api (test/mcp, `test:int`).
export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});

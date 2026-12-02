import { describe, expect, it } from 'vitest';
import { mcpBuildCommand, mcpConfig } from './mcp-config';

describe('mcpConfig', () => {
  it('starts the MCP server from a copy of the repository, with the key and the API address', () => {
    expect(JSON.parse(mcpConfig('pb_test_abc', 'http://localhost:9999/'))).toEqual({
      mcpServers: {
        paybridge: {
          command: 'node',
          args: ['/path/to/paybridge/apps/mcp-server/dist/main.js'],
          env: { PAYBRIDGE_API_URL: 'http://localhost:9999', PAYBRIDGE_AGENT_KEY: 'pb_test_abc' },
        },
      },
    });
  });

  it('leaves a visible placeholder when the Console knows no public API address', () => {
    expect(JSON.parse(mcpConfig('pb_test_abc', '')).mcpServers.paybridge.env.PAYBRIDGE_API_URL).toBe('https://YOUR_PAYBRIDGE_API');
  });

  it('builds the server with the workspace, installing nothing from a registry', () => {
    expect(mcpBuildCommand).toBe('pnpm install\npnpm --filter @paybridge/mcp-server build');
  });
});

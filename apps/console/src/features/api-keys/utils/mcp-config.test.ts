import { describe, expect, it } from 'vitest';
import { claudeCodeCommand, mcpConfig } from './mcp-config';

describe('mcpConfig', () => {
  it('reaches the MCP server by its URL, with the key as a header, and builds nothing', () => {
    expect(JSON.parse(mcpConfig('pb_test_abc', 'http://localhost:9997/mcp/'))).toEqual({
      mcpServers: { paybridge: { url: 'http://localhost:9997/mcp', headers: { Authorization: 'Bearer pb_test_abc' } } },
    });
  });

  it('leaves a visible placeholder when the Console knows no MCP address', () => {
    expect(JSON.parse(mcpConfig('pb_test_abc', '')).mcpServers.paybridge.url).toBe('https://YOUR_PAYBRIDGE_MCP/mcp');
  });
});

describe('claudeCodeCommand', () => {
  it('adds the same server over HTTP', () => {
    expect(claudeCodeCommand('pb_test_abc', 'http://localhost:9997/mcp')).toBe(
      'claude mcp add --transport http paybridge http://localhost:9997/mcp \\\n  --header "Authorization: Bearer pb_test_abc"',
    );
  });
});

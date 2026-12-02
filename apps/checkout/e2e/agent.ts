import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { expect } from '@playwright/test';
import { API_URL } from './env.js';

// An agent as its MCP host runs it: the built MCP server (apps/mcp-server) as
// a process of its own, configured by its two environment variables and spoken
// to over stdio.

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), '../../mcp-server/dist/main.js');

export async function startAgent(agentKey: string) {
  const client = new Client({ name: 'e2e-agent', version: '1.0.0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [SERVER],
      env: { PAYBRIDGE_AGENT_KEY: agentKey, PAYBRIDGE_API_URL: API_URL },
    }),
  );
  return {
    /** Calls a tool that is expected to succeed and returns what the API answered. */
    async use<T = unknown>(tool: string, args: Record<string, unknown> = {}): Promise<T> {
      const result = (await client.callTool({ name: tool, arguments: args })) as CallToolResult;
      const text = result.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
      expect(result.isError ?? false, `${tool}: ${text}`).toBe(false);
      expect(text).not.toContain(agentKey);
      return JSON.parse(text) as T;
    },
    close: () => client.close(),
  };
}

export type Agent = Awaited<ReturnType<typeof startAgent>>;

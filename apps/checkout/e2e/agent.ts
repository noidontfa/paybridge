import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { expect } from '@playwright/test';
import { API_URL } from './env.js';

// The MCP server as it is deployed (apps/mcp-server, built): a service of its
// own on a free port. The agent connects to it by URL with its Agent key.

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), '../../mcp-server/dist/main.js');

async function startMcpServer() {
  const child = spawn(process.execPath, [SERVER], {
    env: { PAYBRIDGE_API_URL: API_URL, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const url = await new Promise<string>((done, fail) => {
    let said = '';
    child.stdout.on('data', (chunk: Buffer) => {
      said += chunk.toString('utf8');
      const ready = /ready \(Test Mode\) at (\S+?),/.exec(said);
      if (ready) done(ready[1]!);
    });
    child.once('error', fail);
    child.once('exit', (code) => fail(new Error(`The MCP server exited with ${code}`)));
  });
  return { url, stop: () => child.kill() };
}

export async function startAgent(agentKey: string) {
  const server = await startMcpServer();
  const client = new Client({ name: 'e2e-agent', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(server.url), {
      requestInit: { headers: { Authorization: `Bearer ${agentKey}` } },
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
    async close() {
      await client.close();
      server.stop();
    },
  };
}

export type Agent = Awaited<ReturnType<typeof startAgent>>;

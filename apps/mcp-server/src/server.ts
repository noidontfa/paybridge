import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { apiClient } from './api-client.js';
import type { Config } from './config.js';
import { AGENT_TOOLS } from './tools.js';

const INSTRUCTIONS =
  'These tools set up PayBridge for a developer, in Test Mode only: no money moves. Changes take effect at once and are recorded under your Agent key. Call get_test_setup_status first, and list what exists before creating more. Amounts are in VND. When a step needs a person in the Console, say so to the developer. A refused call answers with a code and a message from PayBridge: pass the message on rather than working around it.';

export interface ServerOptions {
  /** How long to wait for the API to answer one call. */
  readonly timeoutMs?: number;
}

/** The PayBridge MCP server, not yet connected to a transport. */
export function createPayBridgeMcpServer(
  config: Config,
  options: ServerOptions = {},
): McpServer {
  const server = new McpServer(
    { name: 'paybridge', version: '0.1.0' },
    { instructions: INSTRUCTIONS },
  );
  const call = apiClient(config, options.timeoutMs);
  for (const {
    name,
    title,
    description,
    effect,
    input,
    request,
  } of AGENT_TOOLS) {
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema: input,
        annotations: {
          readOnlyHint: effect === 'read',
          destructiveHint: effect === 'replace',
          openWorldHint: false,
        },
      },
      async (args) => {
        const answer = await call(request(args));
        return {
          content: [{ type: 'text', text: answer.text }],
          isError: !answer.ok,
        };
      },
    );
  }
  return server;
}

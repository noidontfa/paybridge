// The process an MCP host starts: JSON-RPC on stdin and stdout, so anything
// said to a person goes to stderr.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig, type Config } from './config.js';
import { createPayBridgeMcpServer } from './server.js';

let config: Config;
try {
  config = loadConfig(process.env);
} catch (error) {
  process.stderr.write(`PayBridge MCP server: ${(error as Error).message}\n`);
  process.exit(1);
}

await createPayBridgeMcpServer(config).connect(new StdioServerTransport());
process.stderr.write(
  `PayBridge MCP server ready (Test Mode), API ${config.apiUrl}\n`,
);

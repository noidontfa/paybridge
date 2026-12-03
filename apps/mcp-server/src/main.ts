import type { AddressInfo } from 'node:net';
import { loadConfig, type ServiceConfig } from './config.js';
import { createMcpHttpServer, MCP_PATH } from './http.js';

let config: ServiceConfig;
try {
  config = loadConfig(process.env);
} catch (error) {
  process.stderr.write(`PayBridge MCP server: ${(error as Error).message}\n`);
  process.exit(1);
}

const server = createMcpHttpServer(config);
server.listen(config.port, config.host, () => {
  const { port } = server.address() as AddressInfo;
  const host = config.host === '0.0.0.0' ? 'localhost' : config.host;
  process.stdout.write(
    `PayBridge MCP server ready (Test Mode) at http://${host}:${port}${MCP_PATH}, API ${config.apiUrl}\n`,
  );
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}

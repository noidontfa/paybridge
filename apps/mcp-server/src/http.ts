// The MCP server over HTTP, as a service of its own. The protocol is the MCP
// TypeScript SDK's: `createMcpHandler` serves 2026-07-28 and 2025-era clients,
// with a fresh server for each request and no session. What is ours is the
// routing and reading the Agent key: the service holds no key, and each
// request's key is used for that request's calls to the API and then forgotten.
import { createServer, type Server, type ServerResponse } from 'node:http';
import {
  localhostHostValidation,
  originValidation,
  toNodeHandler,
} from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { agentKeyFrom, DEFAULT_HOST } from './config.js';
import { createPayBridgeMcpServer, type ServerOptions } from './server.js';

/** Where an agent's host connects. */
export const MCP_PATH = '/mcp';

const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1'];

const NO_KEY =
  'Send your Agent key in the header "Authorization: Bearer pb_test_...". An Organization Admin creates one in the Console, in Test Mode, under Settings, API Keys.';

function reply(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  res
    .writeHead(status, { 'content-type': 'application/json', ...headers })
    .end(JSON.stringify(body));
}

function refuse(
  res: ServerResponse,
  status: number,
  message: string,
  headers?: Record<string, string>,
) {
  reply(
    res,
    status,
    { jsonrpc: '2.0', error: { code: -32000, message }, id: null },
    headers,
  );
}

// The name only: a message could quote a header.
function report(error: unknown) {
  process.stderr.write(
    `PayBridge MCP server: a request failed (${error instanceof Error ? error.name : 'unknown'})\n`,
  );
}

/** The MCP server, not yet listening. */
export function createMcpHttpServer(
  config: { readonly apiUrl: string; readonly host?: string },
  options: ServerOptions = {},
): Server {
  const handler = createMcpHandler(({ authInfo }) =>
    createPayBridgeMcpServer(
      // Set below: no request reaches the handler without a key.
      { apiUrl: config.apiUrl, agentKey: authInfo!.token },
      options,
    ),
  );
  const serveMcp = toNodeHandler(handler, { onerror: report });
  // An agent's host is not a web page: a browser sends Origin, and none is allowed.
  const originAllowed = originValidation([]);
  // On this machine only, a request must also name this machine (DNS rebinding).
  const hostAllowed = LOOPBACK_HOSTS.includes(config.host ?? DEFAULT_HOST)
    ? localhostHostValidation()
    : () => true;

  const server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    if (path === '/health' && req.method === 'GET') {
      return reply(res, 200, { status: 'ok' });
    }
    if (path !== MCP_PATH) return refuse(res, 404, `MCP is at ${MCP_PATH}.`);
    if (!hostAllowed(req, res) || !originAllowed(req, res)) return;
    const agentKey = agentKeyFrom(req.headers.authorization);
    if (!agentKey) {
      return refuse(res, 401, NO_KEY, { 'www-authenticate': 'Bearer' });
    }
    // The SDK passes `auth` on to the factory above. The API validates the key.
    const auth = { token: agentKey, clientId: 'paybridge-agent', scopes: [] };
    void serveMcp(Object.assign(req, { auth }), res);
  });
  server.on('close', () => void handler.close());
  return server;
}

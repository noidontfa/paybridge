// The MCP server over Streamable HTTP, as a service of its own. It holds no key
// and keeps no session: each request carries the agent's key, which is used for
// that request's calls to the API and then forgotten.
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { agentKeyFrom } from './config.js';
import { createPayBridgeMcpServer, type ServerOptions } from './server.js';

/** Where an agent's host connects. */
export const MCP_PATH = '/mcp';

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

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  apiUrl: string,
  options: ServerOptions,
) {
  const path = (req.url ?? '').split('?')[0];
  if (path === '/health' && req.method === 'GET') {
    return reply(res, 200, { status: 'ok' });
  }
  if (path !== MCP_PATH) return refuse(res, 404, `MCP is at ${MCP_PATH}.`);
  // An agent's host is not a web page; a browser sends Origin and is refused.
  if (req.headers.origin !== undefined) {
    return refuse(res, 403, 'This server does not answer web pages.');
  }
  if (req.method !== 'POST') {
    return refuse(res, 405, 'Only POST is used: no session is kept.', {
      allow: 'POST',
    });
  }
  const agentKey = agentKeyFrom(req.headers.authorization);
  if (!agentKey) {
    return refuse(res, 401, NO_KEY, { 'www-authenticate': 'Bearer' });
  }

  const server = createPayBridgeMcpServer({ apiUrl, agentKey }, options);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}

/** The MCP server, not yet listening. */
export function createMcpHttpServer(
  config: { readonly apiUrl: string },
  options: ServerOptions = {},
): Server {
  return createServer((req, res) => {
    handle(req, res, config.apiUrl, options).catch((error: unknown) => {
      // The name only: a message could quote a header.
      process.stderr.write(
        `PayBridge MCP server: a request failed (${error instanceof Error ? error.name : 'unknown'})\n`,
      );
      if (!res.headersSent) refuse(res, 500, 'Something went wrong.');
      else res.end();
    });
  });
}

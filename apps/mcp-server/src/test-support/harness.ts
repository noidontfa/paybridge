import {
  createServer,
  type IncomingHttpHeaders,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Config } from '../config.js';
import { createPayBridgeMcpServer, type ServerOptions } from '../server.js';

export const AGENT_KEY = 'pb_test_agent_secret_0123456789abcdefghij';

export interface ReceivedRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: unknown;
}

type Answer = (res: ServerResponse, request: ReceivedRequest) => void;

export const json =
  (status: number, body: unknown): Answer =>
  (res) => {
    res
      .writeHead(status, { 'content-type': 'application/json' })
      .end(JSON.stringify(body));
  };

/** A stand-in for the PayBridge API on a free port, recording what it gets. */
export async function startStubApi() {
  const received: ReceivedRequest[] = [];
  let answer: Answer = json(200, { items: [] });
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      const request: ReceivedRequest = {
        method: req.method ?? '',
        url: req.url ?? '',
        headers: req.headers,
        body: text ? (JSON.parse(text) as unknown) : undefined,
      };
      received.push(request);
      answer(res, request);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    received,
    answerWith(next: Answer) {
      answer = next;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** An MCP client connected to the PayBridge server, as an agent's host is. */
export async function connect(config: Config, options?: ServerOptions) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createPayBridgeMcpServer(config, options);
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await server.connect(serverSide);
  await client.connect(clientSide);
  return {
    client,
    call: async (name: string, args: Record<string, unknown> = {}) => {
      const result = (await client.callTool({
        name,
        arguments: args,
      })) as CallToolResult;
      const text = result.content
        .map((c) => (c.type === 'text' ? c.text : ''))
        .join('\n');
      return { isError: result.isError === true, text };
    },
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

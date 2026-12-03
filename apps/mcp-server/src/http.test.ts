import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { createMcpHttpServer } from './http.js';
import { AGENT_KEY, json, startStubApi } from './test-support/harness.js';

// The MCP server as a service of its own: an agent's host gives it a URL and
// the Agent key, and nothing is built or installed on the developer's machine.

const OTHER_KEY = 'pb_test_other_secret_9876543210zyxwvutsrq';

let api: Awaited<ReturnType<typeof startStubApi>>;
let server: ReturnType<typeof createMcpHttpServer>;
let base: string;
const clients: Client[] = [];

beforeEach(async () => {
  api = await startStubApi();
  server = createMcpHttpServer({ apiUrl: api.url });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await api.close();
});

/** `auto` speaks 2026-07-28; the default is the 2025 handshake. */
async function agent(key: string, mode: 'legacy' | 'auto' = 'legacy') {
  const client = new Client(
    { name: 'test-agent', version: '1.0.0' },
    { versionNegotiation: { mode } },
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
    }),
  );
  clients.push(client);
  return client;
}

const initialize = (headers: Record<string, string> = {}) =>
  fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'x', version: '1' },
      },
    }),
  });

describe('the MCP server over HTTP', () => {
  it('lists the tools to an agent that connects with a URL and its key', async () => {
    const { tools } = await (await agent(AGENT_KEY)).listTools();

    expect(tools.map((tool) => tool.name)).toContain('get_test_setup_status');
    expect(tools).toHaveLength(21);
  });

  it.each([
    ['a 2025-era agent', 'legacy'],
    ['a 2026-07-28 agent', 'auto'],
  ] as const)('serves %s', async (_, mode) => {
    const client = await agent(AGENT_KEY, mode);

    await client.callTool({ name: 'list_test_pricing_plans', arguments: {} });

    expect(client.getProtocolEra()).toBe(mode === 'auto' ? 'modern' : 'legacy');
    expect(api.received[0]!.headers.authorization).toBe(`Bearer ${AGENT_KEY}`);
  });

  it("calls the API with the key of the agent that asked, never another's", async () => {
    const first = await agent(AGENT_KEY);
    const second = await agent(OTHER_KEY);

    await Promise.all([
      first.callTool({ name: 'list_test_pricing_plans', arguments: {} }),
      second.callTool({ name: 'list_test_pricing_tables', arguments: {} }),
    ]);

    const sent = Object.fromEntries(
      api.received.map((r) => [r.url, r.headers.authorization]),
    );
    expect(sent).toEqual({
      '/api/agent/pricing-plans': `Bearer ${AGENT_KEY}`,
      '/api/agent/pricing-tables': `Bearer ${OTHER_KEY}`,
    });
  });

  it("passes the API's refusal on, without repeating the key", async () => {
    api.answerWith(
      json(401, { code: 'INVALID_API_KEY', message: `Unknown ${AGENT_KEY}` }),
    );

    const client = await agent(AGENT_KEY);
    const result = await client.callTool({
      name: 'get_test_setup_status',
      arguments: {},
    });

    const text = JSON.stringify(result.content);
    expect(result.isError).toBe(true);
    expect(text).toContain('INVALID_API_KEY');
    expect(text).not.toContain(AGENT_KEY);
  });

  it.each([
    ['no key', {}],
    ['a Live key', { authorization: 'Bearer pb_live_abcdefghijklmnop' }],
    ['a Publishable Key', { authorization: 'Bearer pb_pk_test_abcdefgh' }],
    ['a bare key', { authorization: AGENT_KEY }],
  ])('refuses %s with 401, saying how to send one', async (_, headers) => {
    const response = await initialize(headers as Record<string, string>);
    const text = await response.text();

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
    expect(text).toContain('Authorization: Bearer pb_test_');
    expect(text).not.toContain('abcdefgh');
    expect(text).not.toContain(AGENT_KEY);
    expect(api.received).toEqual([]);
  });

  it('refuses a request from a web page', async () => {
    const response = await initialize({
      authorization: `Bearer ${AGENT_KEY}`,
      origin: 'https://evil.example',
    });

    expect(response.status).toBe(403);
  });

  // On the loopback address, a name that resolves here is still not this machine.
  it('refuses a request made under another host name', async () => {
    const status = await new Promise<number | undefined>((done, fail) => {
      request(
        `${base}/mcp`,
        { method: 'POST', headers: { host: 'evil.example' } },
        (res) => {
          res.resume();
          done(res.statusCode);
        },
      )
        .on('error', fail)
        .end();
    });

    expect(status).toBe(403);
  });

  it.each(['GET', 'DELETE'])(
    'keeps no session, so %s is not allowed',
    async (method) => {
      const response = await fetch(`${base}/mcp`, {
        method,
        headers: { authorization: `Bearer ${AGENT_KEY}` },
      });

      expect(response.status).toBe(405);
    },
  );

  it('answers a health check without a key, and nothing at other paths', async () => {
    const health = await fetch(`${base}/health`);

    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });
    expect((await fetch(`${base}/other`)).status).toBe(404);
  });
});

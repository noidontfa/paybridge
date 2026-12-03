import {
  AGENT_KEY,
  connect,
  json,
  startStubApi,
} from './test-support/harness.js';

let api: Awaited<ReturnType<typeof startStubApi>>;
let mcp: Awaited<ReturnType<typeof connect>>;

beforeEach(async () => {
  api = await startStubApi();
  mcp = await connect({ apiUrl: api.url, agentKey: AGENT_KEY });
});
afterEach(async () => {
  await mcp.close();
  await api.close();
});

const tools = async () => (await mcp.client.listTools()).tools;

describe('the tool list', () => {
  // One tool per agent operation of the spec, and nothing else. That each one
  // reaches its route on the real API is checked in apps/api (test/mcp).
  it('holds exactly the agent operations', async () => {
    expect((await tools()).map((tool) => tool.name).sort()).toEqual([
      'archive_test_pricing_plan',
      'create_test_pricing_plan',
      'create_test_pricing_table',
      'create_test_publishable_key',
      'create_test_webhook_endpoint',
      'delete_test_pricing_table',
      'delete_test_webhook_endpoint',
      'get_test_checkout_snippet',
      'get_test_payment',
      'get_test_setup_status',
      'get_test_webhook_delivery',
      'list_test_payments',
      'list_test_pricing_plans',
      'list_test_pricing_tables',
      'list_test_publishable_keys',
      'list_test_reviews',
      'list_test_webhook_deliveries',
      'list_test_webhook_endpoints',
      'revoke_test_publishable_key',
      'update_test_pricing_plan',
      'update_test_pricing_table',
    ]);
  });

  it('says in every description that the tool acts in Test Mode', async () => {
    for (const tool of await tools()) {
      expect(tool.description, tool.name).toContain('Test Mode');
    }
  });

  // What an agent is refused is not named anywhere it reads about a tool, so it
  // is not invited to try. Argument names and their descriptions count too.
  it('mentions no refused operation, in any tool or in the server instructions', async () => {
    const refused = [
      /\blive\b/i,
      /\bcop(y|ies|ied|ying)\b/i,
      /api[ _-]?keys?\b/i,
      /\busers?\b/i,
      /\binvit/i,
      /\bcredentials?\b/i,
      /gateway[ _-]?connections?\b/i,
      /\borgani[sz]ation settings\b/i,
      /\bresolv/i,
      /\brefund/i,
      /\broll(s|ed|ing)?\b/i,
      /\bre-?send/i,
      /\b(enabl|disabl)/i,
      /\brestor/i,
      /test (event|delivery)\b.*\bsend/i,
      /\bsend\b.*\btest (event|delivery)/i,
      /\bdelet\w*\b[^.]*\b(test data|pricing plan)/i,
    ];
    const read = [
      mcp.client.getInstructions() ?? '',
      ...(await tools()).map((tool) => JSON.stringify(tool)),
    ];

    expect(read[0]).not.toBe('');
    for (const text of read) {
      for (const pattern of refused) {
        expect(text).not.toMatch(pattern);
      }
    }
  });

  it('marks reads as read-only and removals as destructive', async () => {
    const all = await tools();
    const named = (test: (name: string) => boolean) =>
      all.filter((tool) => test(tool.name));

    for (const tool of named((name) => /^(list|get)_/.test(name))) {
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);
    }
    for (const tool of named((name) => !/^(list|get)_/.test(name))) {
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(false);
    }
    for (const tool of named((name) =>
      /^(delete|revoke|archive|update)_/.test(name),
    )) {
      expect(tool.annotations?.destructiveHint, tool.name).toBe(true);
    }
  });

  // An update replaces every field, so an agent must send the whole thing back.
  it.each([
    ['update_test_pricing_plan', 'list_test_pricing_plans'],
    ['update_test_pricing_table', 'list_test_pricing_tables'],
  ])(
    'tells %s to read it from the list and send it back whole',
    async (name, list) => {
      const tool = (await tools()).find((t) => t.name === name)!;

      expect(tool.description).toContain('Replaces every field');
      expect(tool.description).toContain(list);
      expect(tool.description).toContain('send it back whole');
    },
  );

  it('says the signing secret of a Webhook Endpoint is returned only once', async () => {
    const tool = (await tools()).find(
      (t) => t.name === 'create_test_webhook_endpoint',
    )!;

    expect(tool.description).toMatch(/signing secret[^.]*only once/);
  });
});

describe('calling a tool', () => {
  it('sends the Agent key to the API and returns what the API answers', async () => {
    api.answerWith(json(200, { items: [{ id: 'p1', name: 'Pro' }] }));

    const result = await mcp.call('list_test_pricing_plans');

    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toEqual({
      items: [{ id: 'p1', name: 'Pro' }],
    });
    expect(api.received).toHaveLength(1);
    expect(api.received[0]).toMatchObject({
      method: 'GET',
      url: '/api/agent/pricing-plans',
    });
    expect(api.received[0]!.headers.authorization).toBe(`Bearer ${AGENT_KEY}`);
  });

  it('sends the fields of a change as the request body, and the id in the path', async () => {
    const id = '7d1f4a52-2f1e-4d47-9d9b-1a6a35a1c0de';

    await mcp.call('update_test_pricing_plan', {
      pricingPlanId: id,
      name: 'Pro',
      amount: '99000',
      successUrl: null,
    });

    expect(api.received[0]).toMatchObject({
      method: 'POST',
      url: `/api/agent/pricing-plans/${id}`,
    });
    expect(api.received[0]!.body).toEqual({
      name: 'Pro',
      amount: '99000',
      successUrl: null,
    });
  });

  it('sends list filters as the query string, leaving out what was not asked', async () => {
    await mcp.call('list_test_payments', {
      status: 'SUCCEEDED',
      limit: 5,
      q: 'order 1&x=2',
    });

    const url = new URL(api.received[0]!.url, api.url);
    expect(url.pathname).toBe('/api/agent/payments');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: 'SUCCEEDED',
      limit: '5',
      q: 'order 1&x=2',
    });
  });

  it('answers a deletion that has no response body', async () => {
    api.answerWith((res) => res.writeHead(204).end());

    const result = await mcp.call('delete_test_webhook_endpoint', {
      webhookEndpointId: '7d1f4a52-2f1e-4d47-9d9b-1a6a35a1c0de',
    });

    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toEqual({ done: true });
  });

  it.each([
    [
      'an id that is not a UUID, which could reach another path',
      'get_test_payment',
      { paymentId: '../reviews' },
    ],
    [
      'an argument the tool does not take',
      'list_test_pricing_plans',
      { organizationId: 'someone-else' },
    ],
  ])('refuses %s without calling the API', async (_case, name, args) => {
    const result = await mcp.call(name, args);

    expect(result.isError).toBe(true);
    expect(api.received).toEqual([]);
  });

  it("passes on the API's refusal with its code, message and details", async () => {
    api.answerWith(
      json(422, {
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'A Publishable Key needs at least one allowed origin',
        code: 'INVALID_ALLOWED_ORIGINS',
        details: [{ field: 'allowedOrigins', message: 'must not be empty' }],
        path: '/api/agent/publishable-keys',
        requestId: 'req-1',
      }),
    );

    const result = await mcp.call('create_test_publishable_key', {
      label: 'Site',
      allowedOrigins: [],
    });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.text)).toEqual({
      status: 422,
      code: 'INVALID_ALLOWED_ORIGINS',
      message: 'A Publishable Key needs at least one allowed origin',
      details: [{ field: 'allowedOrigins', message: 'must not be empty' }],
      requestId: 'req-1',
    });
  });

  it('reports an answer that is not the API error shape by its status', async () => {
    api.answerWith((res) =>
      res
        .writeHead(502, { 'content-type': 'text/html' })
        .end('<h1>Bad gateway</h1>'),
    );

    const result = await mcp.call('list_test_pricing_plans');

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.text)).toMatchObject({ status: 502 });
  });

  it('does not follow a redirect, so the key goes nowhere but the API address', async () => {
    const elsewhere = await startStubApi();
    api.answerWith((res) =>
      res
        .writeHead(307, {
          location: `${elsewhere.url}/api/agent/pricing-plans`,
        })
        .end(),
    );

    const result = await mcp.call('list_test_pricing_plans');

    expect(result.isError).toBe(true);
    expect(elsewhere.received).toEqual([]);
    await elsewhere.close();
  });

  it.each([200, 401])(
    'never returns the key to the agent, even if a %i answer repeats it',
    async (status) => {
      api.answerWith((res, request) =>
        json(status, {
          message: `You sent ${request.headers.authorization}`,
          items: [AGENT_KEY],
        })(res, request),
      );

      const result = await mcp.call('list_test_pricing_plans');

      expect(result.text).not.toContain(AGENT_KEY);
      expect(result.text).toContain('[Agent key]');
    },
  );

  it('says so when the API cannot be reached', async () => {
    await api.close();

    const result = await mcp.call('list_test_pricing_plans');

    expect(result.isError).toBe(true);
    expect(result.text).toContain('Could not reach the PayBridge API');
    // The server's own address for the API may be private to where it runs.
    expect(result.text).not.toContain(api.url);
    expect(result.text).not.toContain(AGENT_KEY);
  });

  it('warns that a change may have been made when no answer comes in time', async () => {
    api.answerWith(() => {});
    const slow = await connect(
      { apiUrl: api.url, agentKey: AGENT_KEY },
      { timeoutMs: 100 },
    );

    const result = await slow.call('create_test_pricing_plan', {
      name: 'Pro',
      amount: '99000',
    });

    expect(result.isError).toBe(true);
    expect(result.text).toContain('may or may not have been made');
    await slow.close();
  });

  it('writes nothing to the console while serving', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const stderr = vi.spyOn(process.stderr, 'write');

    await mcp.call('list_test_pricing_plans');
    api.answerWith(json(403, { message: 'no', code: 'FORBIDDEN' }));
    await mcp.call('list_test_pricing_plans');

    for (const spy of [...spies, stderr]) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

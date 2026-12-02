import { expect, test } from '@playwright/test';
import { startAgent, type Agent } from './agent.js';
import { signInToConsole } from './console.js';
import { CHECKOUT_URL } from './env.js';
import { startWebhookReceiver, verifies, type WebhookReceiver } from './webhooks.js';

// Agent setup ticket 12, the spec's first scenario: a developer asks an agent
// to add a paid plan to their test site. The agent sets it up through the MCP
// server, the developer pastes the snippet it returns, a Customer pays through
// the Test Gateway, and the Payment reaches the Console and a Webhook
// Endpoint. Nothing is made in Live.
//
// The developer's site is one server on a free localhost port: its page holds
// the agent's snippet and it receives the Webhooks. Pricing Plans are sold in
// VND only, so the spec's "$10" plan is a VND one here.

/** Every Console list that could show something this scenario made. */
const CONSOLE_LISTS = [
  '/api-keys',
  '/pricing-plans',
  '/pricing-tables',
  '/publishable-keys',
  '/webhook-endpoints',
  '/payments',
  '/webhook-deliveries',
];

type Id = { id: string };
type Items<T = Id> = { items: T[] };

let site: WebhookReceiver;
/** What the developer pastes into their page. */
let pasted = '';
let developer: Awaited<ReturnType<typeof signInToConsole>>;
let agent: Agent | undefined;
let agentKeyId: string | undefined;
let endpointId: string | undefined;

test.beforeAll(async () => {
  site = await startWebhookReceiver(0, (req, res) => {
    if (new URL(req.url!, 'http://localhost').pathname !== '/') {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><meta charset="utf-8"><title>My site</title><h1>Pricing</h1>\n${pasted}`);
  });
  developer = await signInToConsole();
});

// The database outlives a local run: leave no Webhook Endpoint pointing at a
// closed port, and no usable Agent key.
test.afterAll(async () => {
  if (endpointId) await agent?.use('delete_test_webhook_endpoint', { webhookEndpointId: endpointId });
  await agent?.close();
  if (agentKeyId) await developer.post('test', `/api-keys/${agentKeyId}/revoke`);
  await site?.close();
});

test('an agent adds a paid plan to a test site, and a test Payment reaches the Console and the Webhook Endpoint', async ({
  page,
}) => {
  const run = Date.now().toString(36);

  // The developer, in the Console, gives their agent an Agent key.
  const key = await developer.post<Id & { key: string }>('test', '/api-keys', {
    label: `E2E ${run}`,
    kind: 'AGENT',
  });
  agentKeyId = key.id;
  agent = await startAgent(key.key);

  // "Add a Pro plan to my test site."
  const plan = await agent.use<Id>('create_test_pricing_plan', { name: `Pro ${run}`, amount: '250000' });
  const table = await agent.use<Id>('create_test_pricing_table', {
    name: `Home ${run}`,
    planIds: [plan.id],
    mainColor: '#4f46e5',
    theme: 'light',
    language: 'en',
    buttonText: 'Buy now',
  });
  const publishableKey = await agent.use<Id>('create_test_publishable_key', {
    label: `My site ${run}`,
    allowedOrigins: [site.origin],
  });
  const endpoint = await agent.use<Id & { secret: string }>('create_test_webhook_endpoint', {
    url: `${site.origin}/webhooks`,
    eventKinds: ['payment.succeeded'],
  });
  endpointId = endpoint.id;
  const { snippet, mode } = await agent.use<{ snippet: string; mode: string }>('get_test_checkout_snippet', {
    pricingTableId: table.id,
    publishableKeyId: publishableKey.id,
  });
  expect(mode).toBe('TEST');
  expect(snippet).toContain(`src="${CHECKOUT_URL}/v1/paybridge.js"`);
  await expect(agent.use('get_test_setup_status')).resolves.toMatchObject({ complete: true });

  // The developer pastes the snippet, unchanged, and a Customer pays.
  pasted = snippet;
  await page.goto(site.origin);
  await page.locator(`[data-plan-id="${plan.id}"]`).getByRole('button', { name: 'Buy now' }).click();
  const frame = page.frameLocator('[data-paybridge-modal] iframe');
  const attemptRequest = page.waitForRequest(
    (r) => r.method() === 'POST' && /\/api\/checkout\/payments\/[^/]+\/attempts$/.test(r.url()),
  );
  await frame.getByRole('button', { name: 'Test Gateway' }).click();
  const paymentId = /\/payments\/([^/]+)\/attempts$/.exec((await attemptRequest).url())![1]!;
  await page.waitForURL(/\/test-gateway\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId('amount')).toHaveText('250,000 VND');
  await page.getByTestId('outcome-PAID').click();
  // Back on the developer's own page, once PayBridge has seen the Payment succeed.
  await page.waitForURL(`${site.origin}/?paymentId=${paymentId}`, { timeout: 30_000 });

  // The developer's server receives the signed Webhook.
  const webhook = await site.succeededEvent(paymentId);
  expect(webhook.path).toBe('/webhooks');
  expect(JSON.parse(webhook.body)).toMatchObject({
    type: 'payment.succeeded',
    mode: 'test',
    data: { paymentId, status: 'SUCCEEDED', gatewayId: 'test' },
  });
  expect(verifies(endpoint.secret, webhook.headers['paybridge-signature'] as string, webhook.body)).toBe(true);

  // What the Console's Payments list and Payment detail read, in Test Mode.
  const paid = { id: paymentId, status: 'SUCCEEDED', amount: '250000', currency: 'VND' };
  const payments = await developer.get<Items>('test', '/payments?limit=100');
  expect(payments.items.find((p) => p.id === paymentId)).toMatchObject(paid);
  await expect(developer.get('test', `/payments/${paymentId}`)).resolves.toMatchObject(paid);

  // What its Webhook deliveries screen reads.
  await expect
    .poll(async () => (await developer.get<Items>('test', `/webhook-deliveries?paymentId=${paymentId}`)).items)
    .toMatchObject([{ status: 'SUCCEEDED', endpoint: { id: endpoint.id } }]);

  // And who it says made the Pricing Plan.
  const plans = await developer.get<Items<Id & { updatedBy: { label: string } }>>('test', '/pricing-plans');
  expect(plans.items.find((p) => p.id === plan.id)?.updatedBy.label).toBe(
    `Agent E2E ${run} (created by Ana Admin (Acme))`,
  );

  // The agent can check the outcome too.
  await expect(agent.use('get_test_payment', { paymentId })).resolves.toMatchObject(paid);
  await expect(agent.use('list_test_webhook_deliveries', { paymentId })).resolves.toMatchObject({
    items: [{ status: 'SUCCEEDED' }],
  });

  // No Live data: the seed makes none, and neither did any step above.
  for (const list of CONSOLE_LISTS) {
    const answer = await developer.get<unknown[] | Items<unknown>>('live', list);
    expect(Array.isArray(answer) ? answer : answer.items, `Live ${list}`).toEqual([]);
  }
});

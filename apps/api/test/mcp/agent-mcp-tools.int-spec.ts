import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { connect } from '@paybridge/mcp-server/testing';
import request from 'supertest';
import type { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import {
  planSchema,
  type PlanBody,
} from '../../src/checkout/infrastructure/http/pricing-plans.controller.js';
import { tableSchema } from '../../src/checkout/infrastructure/http/pricing-tables.controller.js';
import {
  PRICING_TABLE_LANGUAGES,
  PRICING_TABLE_THEMES,
} from '../../src/checkout/domain/entities/pricing-table.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { AGENT_OPERATION_REFUSED } from '../../src/identity/infrastructure/http/agent-endpoint.js';
import { publishableKeySchema } from '../../src/identity/infrastructure/http/publishable-keys.controller.js';
import { ProvisionTestGateway } from '../../src/payment-core/application/use-cases/provision-test-gateway.js';
import {
  PAYMENT_STATUSES,
  REVIEW_REASONS,
} from '../../src/payment-core/domain/statuses.js';
import { paymentsListQuerySchema } from '../../src/payment-core/infrastructure/http/console/payments-list.query.js';
import { reviewsListQuerySchema } from '../../src/payment-core/infrastructure/http/console/reviews-list.query.js';
import { OutboxRelay } from '../../src/payment-core/infrastructure/queue/outbox-relay.js';
import { PAYMENT_EVENT_KINDS } from '../../src/webhooks/domain/entities/event-kinds.js';
import { DELIVERY_KINDS } from '../../src/webhooks/domain/entities/test-event.js';
import { listQuerySchema as deliveriesListQuerySchema } from '../../src/webhooks/infrastructure/http/webhook-deliveries.controller.js';
import { webhookEndpointSchema } from '../../src/webhooks/infrastructure/http/webhook-endpoints.controller.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { discoverRoutes, isAgentRoute } from '../setup/routes.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 10: the MCP server's tools against the agent routes of
// the running API, on real PostgreSQL: one tool per route, the same inputs,
// and a developer's setup done through them.

const prisma = createTestPrismaClient();
let moduleRef: TestingModule;
let app: INestApplication;
let apiUrl: string;
/** What reached the API, as `METHOD /path`. */
let requests: string[] = [];

/** Stands in for the developer's system a Webhook Endpoint points at. */
let receiver: Server;
let receiverUrl: string;

beforeAll(async () => {
  receiver = createServer((req, res) => {
    req.resume();
    req.on('end', () => res.end('ok'));
  });
  await new Promise<void>((done) => receiver.listen(0, '127.0.0.1', done));
  receiverUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;

  moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.listen(0, '127.0.0.1');
  const server = app.getHttpServer() as Server;
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  server.prependListener('request', (req) => {
    requests.push(`${req.method} ${req.url!.split('?')[0]}`);
  });
});
afterAll(async () => {
  await app.close();
  receiver.closeAllConnections();
  await new Promise((done) => receiver.close(done));
  await prisma.$disconnect();
});

let organizationId: string;
let admin: SignedInHttp;
let agent: { id: string; key: string };
let mcp: Awaited<ReturnType<typeof connect>>;

beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  organizationId = await createOrganization(prisma);
  await moduleRef.get(ProvisionTestGateway).forOrganization(organizationId);
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  agent = created.body as { id: string; key: string };
  mcp = await connect({ apiUrl, agentKey: agent.key });
  requests = [];
});
afterEach(async () => {
  await mcp.close();
});

const anyId = () => randomUUID();

const plan = { name: 'Pro', amount: '250000' };
const look = {
  mainColor: '#4f46e5',
  theme: 'light',
  language: 'en',
  buttonText: 'Buy now',
};

/** Arguments of the right shape for each tool; the ids name nothing. */
const sampleArguments = (): Record<string, Record<string, unknown>> => ({
  get_test_setup_status: {},
  list_test_pricing_plans: {},
  create_test_pricing_plan: plan,
  update_test_pricing_plan: { pricingPlanId: anyId(), ...plan },
  archive_test_pricing_plan: { pricingPlanId: anyId() },
  list_test_pricing_tables: {},
  create_test_pricing_table: { name: 'Home', planIds: [anyId()], ...look },
  update_test_pricing_table: {
    pricingTableId: anyId(),
    name: 'Home',
    planIds: [anyId()],
    ...look,
  },
  delete_test_pricing_table: { pricingTableId: anyId() },
  get_test_checkout_snippet: {
    pricingTableId: anyId(),
    publishableKeyId: anyId(),
  },
  list_test_publishable_keys: {},
  create_test_publishable_key: {
    label: 'Dev',
    allowedOrigins: ['http://localhost:3000'],
  },
  revoke_test_publishable_key: { publishableKeyId: anyId() },
  list_test_webhook_endpoints: {},
  create_test_webhook_endpoint: {
    url: `${receiverUrl}/hooks`,
    eventKinds: ['payment.created'],
  },
  delete_test_webhook_endpoint: { webhookEndpointId: anyId() },
  list_test_payments: {},
  get_test_payment: { paymentId: anyId() },
  list_test_reviews: {},
  list_test_webhook_deliveries: {},
  get_test_webhook_delivery: { deliveryId: anyId() },
});

const withoutIds = (operation: string) =>
  operation.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, ':id');

const toolsByName = async () =>
  new Map((await mcp.client.listTools()).tools.map((t) => [t.name, t]));

/** The arguments a tool takes, less the ids that go in the path. */
async function argumentsOf(name: string, ...inPath: string[]) {
  const schema = (await toolsByName()).get(name)!.inputSchema;
  return Object.keys(schema.properties ?? {})
    .filter((key) => !inPath.includes(key))
    .sort();
}

const fieldsOf = (shape: z.ZodRawShape) => Object.keys(shape).sort();

describe('the MCP tools and the agent routes', () => {
  // Both ways: a tool for each route the API serves to agents, and no tool for
  // anything else. A new agent route fails this until it has its tool.
  it('match one to one', async () => {
    const samples = sampleArguments();
    expect([...(await toolsByName()).keys()].sort()).toEqual(
      Object.keys(samples).sort(),
    );

    const reached: string[] = [];
    for (const [name, args] of Object.entries(samples)) {
      requests = [];
      const result = await mcp.call(name, args);

      expect(requests, `${name}: ${result.text}`).toHaveLength(1);
      expect(result.text, name).not.toContain(AGENT_OPERATION_REFUSED);
      reached.push(withoutIds(requests[0]!));
    }

    const offered = discoverRoutes(moduleRef)
      .filter(isAgentRoute)
      .map((r) => withoutIds(`${r.method.toUpperCase()} ${r.url}`));
    expect(reached.sort()).toEqual(offered.sort());
  });

  // An update replaces every field, so a field the API gains and a tool lacks
  // would be reset by every update an agent makes.
  it('take the same fields and filters', async () => {
    expect(await argumentsOf('create_test_pricing_plan')).toEqual(
      fieldsOf(planSchema.shape),
    );
    expect(
      await argumentsOf('update_test_pricing_plan', 'pricingPlanId'),
    ).toEqual(fieldsOf(planSchema.shape));
    expect(await argumentsOf('create_test_pricing_table')).toEqual(
      fieldsOf(tableSchema.shape),
    );
    expect(
      await argumentsOf('update_test_pricing_table', 'pricingTableId'),
    ).toEqual(fieldsOf(tableSchema.shape));
    expect(await argumentsOf('create_test_publishable_key')).toEqual(
      fieldsOf(publishableKeySchema.shape),
    );
    expect(await argumentsOf('create_test_webhook_endpoint')).toEqual(
      fieldsOf(webhookEndpointSchema.shape),
    );
    expect(await argumentsOf('list_test_payments')).toEqual(
      fieldsOf(paymentsListQuerySchema.in.shape),
    );
    expect(await argumentsOf('list_test_reviews')).toEqual(
      // Reviews have one sort order, so there is nothing to choose.
      fieldsOf(reviewsListQuerySchema.in.shape).filter((f) => f !== 'sort'),
    );
    expect(await argumentsOf('list_test_webhook_deliveries')).toEqual(
      fieldsOf(deliveriesListQuerySchema.in.shape),
    );
  });

  // The tools state the API's choices for themselves (the MCP server is a
  // separate program), so every list of choices a tool offers is held to the
  // API's here. One that is added to a tool and not below fails too.
  it('offer the same choices', async () => {
    const tables = {
      theme: PRICING_TABLE_THEMES,
      language: PRICING_TABLE_LANGUAGES,
    };
    const payments = paymentsListQuerySchema.in.shape;
    const reviews = reviewsListQuerySchema.in.shape;
    const deliveries = deliveriesListQuerySchema.in.shape;
    const api: Record<string, readonly string[]> = {
      'create_test_pricing_table.theme': tables.theme,
      'create_test_pricing_table.language': tables.language,
      'update_test_pricing_table.theme': tables.theme,
      'update_test_pricing_table.language': tables.language,
      'create_test_webhook_endpoint.eventKinds': PAYMENT_EVENT_KINDS,
      'list_test_payments.status': PAYMENT_STATUSES,
      'list_test_payments.sort': choicesOf(payments.sort),
      'list_test_payments.order': choicesOf(payments.order),
      'list_test_reviews.reason': REVIEW_REASONS,
      'list_test_reviews.state': choicesOf(reviews.state),
      'list_test_reviews.order': choicesOf(reviews.order),
      'list_test_webhook_deliveries.status': choicesOf(deliveries.status),
      'list_test_webhook_deliveries.kind': DELIVERY_KINDS,
    };

    const offered: Record<string, string[]> = {};
    for (const [name, tool] of await toolsByName()) {
      for (const [field, schema] of Object.entries(
        tool.inputSchema.properties ?? {},
      )) {
        const property = schema as {
          enum?: string[];
          items?: { enum?: string[] };
        };
        const values = property.enum ?? property.items?.enum;
        if (values) offered[`${name}.${field}`] = [...values].sort();
      }
    }

    expect(offered).toEqual(
      Object.fromEntries(
        Object.entries(api).map(([key, values]) => [key, [...values].sort()]),
      ),
    );
  });
});

/** The choices of an optional list filter, read from the API's query schema. */
function choicesOf(param: unknown): string[] {
  const { out } = param as { out: z.ZodOptional<z.ZodEnum> };
  return out.unwrap().options.map(String);
}

/** Calls a tool that is expected to succeed and returns what the API answered. */
async function ok<T = Record<string, unknown>>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const result = await mcp.call(name, args);
  expect(result.isError, `${name}: ${result.text}`).toBe(false);
  expect(result.text).not.toContain(agent.key);
  return JSON.parse(result.text) as T;
}

/** Calls a tool the API is expected to refuse and returns the refusal. */
async function refused(name: string, args: Record<string, unknown> = {}) {
  const result = await mcp.call(name, args);
  expect(result.isError, `${name}: ${result.text}`).toBe(true);
  expect(result.text).not.toContain(agent.key);
  return JSON.parse(result.text) as {
    status: number;
    code?: string;
    message: string;
  };
}

type Id = { id: string };
type Items<T = Id> = { items: T[] };
const by = 'Agent Cursor dev (created by Test ORGANIZATION_ADMIN)';

describe('an agent setting up a shop through the MCP server', () => {
  it('creates everything, gets the snippet and sees a Test Payment', async () => {
    await expect(ok('get_test_setup_status')).resolves.toMatchObject({
      mode: 'TEST',
      complete: false,
    });

    const created = await ok<Id & PlanBody>('create_test_pricing_plan', {
      ...plan,
      description: 'Everything',
      features: [{ text: 'Support', included: true }],
    });
    const table = await ok<Id>('create_test_pricing_table', {
      name: 'Home',
      planIds: [created.id],
      recommendedPlanId: created.id,
      ...look,
    });
    const publishableKey = await ok<Id & { key: string }>(
      'create_test_publishable_key',
      { label: 'My site', allowedOrigins: ['http://localhost:3000'] },
    );
    const endpoint = await ok<Id & { secret: string }>(
      'create_test_webhook_endpoint',
      { url: `${receiverUrl}/hooks`, eventKinds: ['payment.created'] },
    );
    expect(endpoint.secret).toMatch(/^whsec_/);

    const snippet = await ok<{ snippet: string; mode: string }>(
      'get_test_checkout_snippet',
      { pricingTableId: table.id, publishableKeyId: publishableKey.id },
    );
    expect(snippet.mode).toBe('TEST');
    expect(snippet.snippet).toContain(publishableKey.key);
    expect(snippet.snippet).toContain(table.id);
    await expect(ok('get_test_setup_status')).resolves.toMatchObject({
      complete: true,
    });

    // The plan read from the list and sent back whole, with one change.
    await ok('update_test_pricing_plan', {
      pricingPlanId: created.id,
      ...plan,
      amount: '300000',
      description: 'Everything',
      features: [{ text: 'Support', included: true }],
    });
    await expect(ok('list_test_pricing_plans')).resolves.toMatchObject({
      items: [
        {
          amount: '300000',
          description: 'Everything',
        },
      ],
    });
    const inConsole = await admin
      .get('/internal/pricing-plans')
      .set('X-Mode', 'test')
      .expect(200);
    expect(inConsole.body.items[0].updatedBy.label).toBe(by);
    await ok('update_test_pricing_table', {
      pricingTableId: table.id,
      name: 'Home page',
      planIds: [created.id],
      ...look,
    });

    const paymentsKey = await createApiKey(
      prisma,
      organizationId,
      'shop',
      'TEST',
    );
    const payment = await request(app.getHttpServer())
      .post('/api/payments')
      .set(bearer(paymentsKey))
      .send({ amount: '300000', currency: 'VND', upstreamReference: 'order-1' })
      .expect(201);
    const paymentId = (payment.body as Id).id;
    await moduleRef.get(OutboxRelay).publishPending();

    await expect(
      ok<Items>('list_test_payments', { status: 'PENDING', limit: 5 }),
    ).resolves.toMatchObject({ items: [{ id: paymentId }] });
    await expect(ok('get_test_payment', { paymentId })).resolves.toMatchObject({
      id: paymentId,
      amount: '300000',
    });
    await expect(ok('list_test_reviews')).resolves.toMatchObject({
      items: [],
    });
    await expect
      .poll(
        async () =>
          (
            await ok<Items<{ status: string }>>(
              'list_test_webhook_deliveries',
              { paymentId },
            )
          ).items[0]?.status,
        { timeout: 10_000 },
      )
      .toBe('SUCCEEDED');
    const deliveries = await ok<Items>('list_test_webhook_deliveries');
    const delivery = await ok('get_test_webhook_delivery', {
      deliveryId: deliveries.items[0]!.id,
    });
    expect(JSON.stringify(delivery)).not.toContain(endpoint.secret);

    const endpoints = await ok('list_test_webhook_endpoints');
    expect(JSON.stringify(endpoints)).not.toContain(endpoint.secret);
    await expect(
      ok('delete_test_webhook_endpoint', { webhookEndpointId: endpoint.id }),
    ).resolves.toEqual({ done: true });
    await ok('revoke_test_publishable_key', {
      publishableKeyId: publishableKey.id,
    });
    await expect(
      refused('get_test_checkout_snippet', {
        pricingTableId: table.id,
        publishableKeyId: publishableKey.id,
      }),
    ).resolves.toMatchObject({ status: 409, code: 'PUBLISHABLE_KEY_REVOKED' });
    await ok('delete_test_pricing_table', { pricingTableId: table.id });
    await ok('archive_test_pricing_plan', { pricingPlanId: created.id });
    await expect(ok('list_test_pricing_tables')).resolves.toEqual({
      items: [],
    });
    await expect(ok('list_test_publishable_keys')).resolves.toMatchObject({
      items: [{ id: publishableKey.id }],
    });

    expect(await prisma.pricingPlan.count({ where: { mode: 'LIVE' } })).toBe(0);
  });

  it("gets the API's own error codes", async () => {
    await expect(
      refused('create_test_publishable_key', {
        label: 'Nowhere',
        allowedOrigins: [],
      }),
    ).resolves.toMatchObject({ code: 'INVALID_ALLOWED_ORIGINS' });
    await expect(
      refused('archive_test_pricing_plan', { pricingPlanId: anyId() }),
    ).resolves.toMatchObject({ status: 404, code: 'PRICING_PLAN_NOT_FOUND' });
  });

  it('is told in plain words once its key is revoked', async () => {
    await admin
      .post(`/internal/api-keys/${agent.id}/revoke`)
      .set('X-Mode', 'test')
      .expect(200);

    const refusal = await refused('list_test_pricing_plans');

    expect(refusal).toMatchObject({ status: 401, code: 'INVALID_API_KEY' });
    expect(refusal.message).toContain('This Agent key is not accepted');
  });
});

import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { CheckoutSettings } from '../../src/checkout/domain/services/checkout-settings.js';
import { START_RATE_LIMIT_OPTIONS } from '../../src/checkout/infrastructure/rate-limit/redis-start-rate-limiter.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { ProvisionTestGateway } from '../../src/payment-core/application/use-cases/provision-test-gateway.js';
import { bearer } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 06: an agent reads the Embedded Checkout snippet for a
// Test Pricing Table and a Test Publishable Key, and what the snippet carries
// starts a Test Payment on the developer's own machine (ADRs 0009 and 0013).
// Over HTTP on real PostgreSQL.

const prisma = createTestPrismaClient();
let moduleRef: TestingModule;
let app: INestApplication;

async function boot(checkoutAppUrl?: {
  readonly value: string | undefined;
}): Promise<[TestingModule, INestApplication]> {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(START_RATE_LIMIT_OPTIONS)
    .useValue({
      perPublishableKey: 1_000_000,
      perClientIp: 1_000_000,
      windowSeconds: 60,
      redisUrl: process.env.REDIS_URL,
      keyPrefix: process.env.QUEUE_PREFIX,
    });
  if (checkoutAppUrl) {
    builder.overrideProvider(CheckoutSettings).useValue({
      allowInsecureUrls: false,
      checkoutAppUrl: checkoutAppUrl.value,
    });
  }
  const compiled = await builder.compile();
  const booted = compiled.createNestApplication({ logger: false });
  applyGlobalPrefix(booted);
  await booted.init();
  return [compiled, booted];
}

beforeAll(async () => {
  [moduleRef, app] = await boot();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const PLANS = '/api/agent/pricing-plans';
const TABLES = '/api/agent/pricing-tables';
const KEYS = '/api/agent/publishable-keys';
/** The developer's page, on a port the key does not list. */
const PAGE = 'http://localhost:61234';

let organizationId: string;
let admin: SignedInHttp;
let agentKey: string;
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
  agentKey = created.body.key as string;
});

const server = () => app.getHttpServer();
const asAgent = {
  get: (path: string) => request(server()).get(path).set(bearer(agentKey)),
  post: (path: string, body: object = {}) =>
    request(server()).post(path).set(bearer(agentKey)).send(body),
};

const look = {
  mainColor: '#4f46e5',
  theme: 'light',
  language: 'en',
  buttonText: 'Buy now',
};

/** A Test Pricing Plan in a Test Pricing Table, and a key for `localhost`. */
async function setUp() {
  const plan = await asAgent
    .post(PLANS, { name: 'Pro', amount: '250000' })
    .expect(201);
  const planId = plan.body.id as string;
  const table = await asAgent
    .post(TABLES, { name: 'Home page', planIds: [planId], ...look })
    .expect(201);
  const key = await asAgent
    .post(KEYS, {
      label: 'My machine',
      allowedOrigins: ['http://localhost:5173'],
    })
    .expect(201);
  return {
    planId,
    tableId: table.body.id as string,
    publishableKey: key.body as { id: string; key: string },
  };
}

const snippetPath = (tableId: string, publishableKeyId: string) =>
  `${TABLES}/${tableId}/snippet?publishableKeyId=${publishableKeyId}`;

/** What the SDK reads off the script tag. */
function attributeOf(snippet: string, name: string): string {
  const found = new RegExp(`${name}="([^"]*)"`).exec(snippet);
  expect(found).not.toBeNull();
  return found![1]!;
}

describe('reading the Embedded Checkout snippet with an Agent key', () => {
  it('returns the script tag for the table and the key, stated to be a Test snippet', async () => {
    const { tableId, publishableKey } = await setUp();

    const res = await asAgent
      .get(snippetPath(tableId, publishableKey.id))
      .expect(200);

    expect(res.body).toEqual({
      mode: 'TEST',
      notice:
        'This is a Test snippet: it uses a Test Publishable Key and a Test Pricing Table, and no money moves. Going Live needs a person in the Console.',
      snippet:
        '<!-- PayBridge Test snippet: Test Mode, no money moves. -->\n' +
        '<script src="http://localhost:3200/v1/paybridge.js"\n' +
        `  data-key="${publishableKey.key}"\n` +
        `  data-table="${tableId}"></script>`,
      pricingTableId: tableId,
      publishableKeyId: publishableKey.id,
      allowedOrigins: ['http://localhost:5173'],
    });
  });

  it('gives a snippet whose key starts a Test Payment through the checkout endpoints', async () => {
    const { planId, tableId, publishableKey } = await setUp();
    const { body } = await asAgent
      .get(snippetPath(tableId, publishableKey.id))
      .expect(200);
    const key = attributeOf(body.snippet, 'data-key');
    const table = attributeOf(body.snippet, 'data-table');
    const fromThePage = (call: request.Test) =>
      call.set(bearer(key)).set('Origin', PAGE);

    const shown = await fromThePage(
      request(server()).get(`/api/checkout/pricing-tables/${table}`),
    ).expect(200);
    expect(shown.body.plans).toMatchObject([{ id: planId, buyable: true }]);
    const started = await fromThePage(
      request(server()).post('/api/checkout/payments'),
    )
      .send({ pricingPlanId: planId, sessionToken: randomUUID() })
      .expect(201);
    await fromThePage(
      request(server()).post(
        `/api/checkout/payments/${started.body.id}/attempts`,
      ),
    )
      .send({ gatewayId: 'test', returnUrl: `${PAGE}/result` })
      .expect(201);

    // An agent reads Test Payments only, so finding it there says its Mode.
    const payment = await asAgent
      .get(`/api/agent/payments/${started.body.id}`)
      .expect(200);
    expect(payment.body).toMatchObject({ amount: '250000' });
    const stored = await prisma.payment.findUniqueOrThrow({
      where: { id: started.body.id as string },
    });
    expect(stored).toMatchObject({ organizationId, mode: 'TEST' });
  });
});

describe('what an Agent key gets no snippet for', () => {
  it('refuses a revoked Publishable Key', async () => {
    const { tableId, publishableKey } = await setUp();
    await asAgent.post(`${KEYS}/${publishableKey.id}/revoke`).expect(200);

    const res = await asAgent
      .get(snippetPath(tableId, publishableKey.id))
      .expect(409);

    expect(res.body.code).toBe('PUBLISHABLE_KEY_REVOKED');
  });

  it('treats a Live Publishable Key and a Live Pricing Table as missing', async () => {
    const { tableId, publishableKey } = await setUp();
    const livePlan = await admin
      .post('/internal/pricing-plans')
      .set('X-Mode', 'live')
      .send({ name: 'Live Pro', amount: '250000' })
      .expect(201);
    const liveTable = await admin
      .post('/internal/pricing-tables')
      .set('X-Mode', 'live')
      .send({ name: 'Live', planIds: [livePlan.body.id], ...look })
      .expect(201);
    const liveKey = await admin
      .post('/internal/publishable-keys')
      .set('X-Mode', 'live')
      .send({ label: 'Live', allowedOrigins: ['https://shop.example.com'] })
      .expect(201);

    const withLiveKey = await asAgent
      .get(`${snippetPath(tableId, liveKey.body.id)}&mode=live`)
      .set('X-Mode', 'live')
      .expect(404);
    const withLiveTable = await asAgent
      .get(snippetPath(liveTable.body.id, publishableKey.id))
      .set('X-Mode', 'live')
      .expect(404);

    expect(withLiveKey.body.code).toBe('PUBLISHABLE_KEY_NOT_FOUND');
    expect(withLiveTable.body.code).toBe('PRICING_TABLE_NOT_FOUND');
  });

  it("treats another Organization's key and table as missing", async () => {
    const mine = await setUp();
    const strangerId = await createOrganization(prisma, 'Stranger');
    const stranger = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId: strangerId,
    });
    const plan = await stranger
      .post('/internal/pricing-plans')
      .set('X-Mode', 'test')
      .send({ name: 'Theirs', amount: '250000' })
      .expect(201);
    const table = await stranger
      .post('/internal/pricing-tables')
      .set('X-Mode', 'test')
      .send({ name: 'Theirs', planIds: [plan.body.id], ...look })
      .expect(201);
    const key = await stranger
      .post('/internal/publishable-keys')
      .set('X-Mode', 'test')
      .send({ label: 'Theirs', allowedOrigins: ['https://shop.example.com'] })
      .expect(201);

    const withTheirKey = await asAgent
      .get(snippetPath(mine.tableId, key.body.id))
      .expect(404);
    const withTheirTable = await asAgent
      .get(snippetPath(table.body.id, mine.publishableKey.id))
      .expect(404);

    expect(withTheirKey.body.code).toBe('PUBLISHABLE_KEY_NOT_FOUND');
    expect(withTheirTable.body.code).toBe('PRICING_TABLE_NOT_FOUND');
  });

  it.each(['', '?publishableKeyId=not-an-id'])(
    'refuses a request without a Publishable Key id (%j)',
    async (query) => {
      const { tableId } = await setUp();

      await asAgent.get(`${TABLES}/${tableId}/snippet${query}`).expect(400);
    },
  );

  it('says so when this PayBridge has no checkout app to load the script from', async () => {
    const { tableId, publishableKey } = await setUp();
    const [, unconfigured] = await boot({ value: undefined });

    try {
      const res = await request(unconfigured.getHttpServer())
        .get(snippetPath(tableId, publishableKey.id))
        .set(bearer(agentKey))
        .expect(503);

      expect(res.body.code).toBe('CHECKOUT_APP_NOT_CONFIGURED');
    } finally {
      await unconfigured.close();
    }
  });
});

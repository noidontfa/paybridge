import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { createRepositories as createCheckoutRepositories } from '../../src/checkout/infrastructure/prisma/repositories.js';
import { START_RATE_LIMIT_OPTIONS } from '../../src/checkout/infrastructure/rate-limit/redis-start-rate-limiter.js';
import type { OrganizationScope } from '../../src/common/organization-scope.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { hashApiKey } from '../../src/identity/application/api-key-secret.js';
import {
  CreateApiKey,
  ListApiKeys,
} from '../../src/identity/application/use-cases/api-keys.js';
import {
  CreatePublishableKey,
  ListPublishableKeys,
  SetPublishableKeyOrigins,
} from '../../src/identity/application/use-cases/publishable-keys.js';
import { InvalidAllowedOriginsError } from '../../src/identity/domain/entities/publishable-key.js';
import { PublishableKeyRules } from '../../src/identity/domain/services/publishable-key-rules.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import {
  createPricingPlan,
  createPublishableKey,
  SHOP_ORIGIN,
} from '../setup/checkout.js';
import {
  DEFAULT_ORGANIZATION_ID,
  defaultScope,
  testScope,
} from '../setup/organizations.js';
import { connectFakeGateway, resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp } from '../setup/users.js';

// Test Mode ticket 02 (ADR 0011): API Keys and Publishable Keys are created
// in a Mode, show it in their prefix, and every request runs in its key's
// Mode. The app runs with production's Publishable Key rules (no localhost
// for Live keys), which the other suites cannot reach.

const prisma = createTestPrismaClient();
const checkoutRepos = createCheckoutRepositories({ db: prisma });
let moduleRef: TestingModule;
let app: INestApplication;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PublishableKeyRules)
    .useValue(new PublishableKeyRules(false))
    .overrideProvider(START_RATE_LIMIT_OPTIONS)
    .useValue({
      perPublishableKey: 1_000_000,
      perClientIp: 1_000_000,
      windowSeconds: 60,
      redisUrl: process.env.REDIS_URL,
      keyPrefix: process.env.QUEUE_PREFIX,
    })
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});
/** The suspension tests must not leave the shared Organization suspended. */
const reactivate = () =>
  prisma.organization.update({
    where: { id: DEFAULT_ORGANIZATION_ID },
    data: { status: 'ACTIVE' },
  });
beforeEach(async () => {
  await resetDatabase(prisma);
  await connectFakeGateway(prisma, 'TEST');
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  await reactivate();
});
afterEach(reactivate);

const server = () => app.getHttpServer();
const actor = {
  userId: randomUUID(),
  role: 'ORGANIZATION_ADMIN' as const,
  name: 'Admin',
};
const RETURN_URL = 'https://shop.example.com/back';
const SESSION = 'session-token-0123456789abcdef';

const newPayment = () => ({
  amount: '150000',
  currency: 'VND',
  upstreamReference: `order-${randomUUID()}`,
});

async function createPublishableKeyIn(
  scope: OrganizationScope,
  allowedOrigins: string[] = [SHOP_ORIGIN],
) {
  return moduleRef
    .get(CreatePublishableKey)
    .execute(scope, { label: 'Shop', allowedOrigins }, actor);
}

describe('creating keys', () => {
  it.each([
    ['TEST', testScope, /^pb_test_/],
    ['LIVE', defaultScope, /^pb_live_/],
  ] as const)(
    'makes a %s API Key with its Mode in the prefix',
    async (mode, scope, prefix) => {
      const { apiKey, key } = await moduleRef
        .get(CreateApiKey)
        .execute(scope, { label: 'Billing', kind: 'PAYMENTS' }, actor);

      expect(key).toMatch(prefix);
      expect(apiKey.prefix).toMatch(prefix);
      expect(apiKey.mode).toBe(mode);
      const row = await prisma.apiKey.findUniqueOrThrow({
        where: { id: apiKey.id },
      });
      expect(row.mode).toBe(mode);
    },
  );

  it.each([
    ['TEST', testScope, /^pb_pk_test_/],
    ['LIVE', defaultScope, /^pb_pk_live_/],
  ] as const)(
    'makes a %s Publishable Key with its Mode in the prefix',
    async (mode, scope, prefix) => {
      const created = await createPublishableKeyIn(scope);

      expect(created.key).toMatch(prefix);
      expect(created.mode).toBe(mode);
    },
  );

  it("creates a User's keys in Live from the Console, whatever the body says", async () => {
    const http = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
    });

    const apiKey = await http
      .post('/internal/api-keys')
      .send({ label: 'Billing', mode: 'TEST' })
      .expect(201);
    const publishable = await http
      .post('/internal/publishable-keys')
      .send({ label: 'Shop', allowedOrigins: [SHOP_ORIGIN], mode: 'TEST' })
      .expect(201);

    expect(apiKey.body.key).toMatch(/^pb_live_/);
    expect(publishable.body.key).toMatch(/^pb_pk_live_/);
  });
});

describe('key listings', () => {
  it("return only the Mode's own keys", async () => {
    const liveApi = await moduleRef
      .get(CreateApiKey)
      .execute(defaultScope, { label: 'Live', kind: 'PAYMENTS' }, actor);
    const testApi = await moduleRef
      .get(CreateApiKey)
      .execute(testScope, { label: 'Test', kind: 'PAYMENTS' }, actor);
    const livePk = await createPublishableKeyIn(defaultScope);
    const testPk = await createPublishableKeyIn(testScope);

    const ids = (items: readonly { id: string }[]) => items.map((k) => k.id);
    expect(ids(await moduleRef.get(ListApiKeys).execute(testScope))).toEqual([
      testApi.apiKey.id,
    ]);
    expect(ids(await moduleRef.get(ListApiKeys).execute(defaultScope))).toEqual(
      [liveApi.apiKey.id],
    );
    expect(
      ids(await moduleRef.get(ListPublishableKeys).execute(testScope)),
    ).toEqual([testPk.id]);
    expect(
      ids(await moduleRef.get(ListPublishableKeys).execute(defaultScope)),
    ).toEqual([livePk.id]);
  });
});

describe('the public payments API', () => {
  const create = (key: string) =>
    request(server()).post('/api/payments').set(bearer(key)).send(newPayment());

  it('creates Test Payments and PaymentTransactions with a Test key', async () => {
    const key = await createApiKey(prisma, undefined, 'Test', 'TEST');

    const created = await create(key).expect(201);
    await request(server())
      .post(`/api/payments/${created.body.id}/attempts`)
      .set(bearer(key))
      .send({ gatewayId: 'fake', returnUrl: RETURN_URL })
      .expect(201);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: created.body.id as string },
      include: { transactions: true },
    });
    expect(payment.mode).toBe('TEST');
    expect(payment.transactions.map((a) => a.mode)).toEqual(['TEST']);
    await request(server())
      .get(`/api/payments/${payment.id}`)
      .set(bearer(key))
      .expect(200);
  });

  it.each([
    ['a Test key', 'TEST', 'LIVE'],
    ['a Live key', 'LIVE', 'TEST'],
  ] as const)(
    'gives %s "not found" for the other Mode\'s Payment on every endpoint',
    async (_name, keyMode, otherMode) => {
      const owner = await createApiKey(prisma, undefined, 'Owner', otherMode);
      const caller = await createApiKey(prisma, undefined, 'Caller', keyMode);
      const { body } = await create(owner).expect(201);
      const id = body.id as string;

      await request(server())
        .get(`/api/payments/${id}`)
        .set(bearer(caller))
        .expect(404);
      await request(server())
        .post(`/api/payments/${id}/cancel`)
        .set(bearer(caller))
        .expect(404);
      await request(server())
        .post(`/api/payments/${id}/attempts`)
        .set(bearer(caller))
        .send({ gatewayId: 'fake', returnUrl: RETURN_URL })
        .expect(404);

      const payment = await prisma.payment.findUniqueOrThrow({
        where: { id },
        include: { transactions: true },
      });
      expect(payment.status).toBe('PENDING');
      expect(payment.transactions).toEqual([]);
    },
  );

  it('lets each Mode use the same Upstream Reference', async () => {
    const live = await createApiKey(prisma, undefined, 'Live', 'LIVE');
    const test = await createApiKey(prisma, undefined, 'Test', 'TEST');
    const body = newPayment();

    await request(server())
      .post('/api/payments')
      .set(bearer(live))
      .send(body)
      .expect(201);
    await request(server())
      .post('/api/payments')
      .set(bearer(test))
      .send(body)
      .expect(201);
  });

  it("never lets a header, query or body parameter change the key's Mode", async () => {
    const key = await createApiKey(prisma, undefined, 'Test', 'TEST');

    const viaHeaderAndQuery = await request(server())
      .post('/api/payments?mode=LIVE&livemode=true')
      .set(bearer(key))
      .set('X-PayBridge-Mode', 'LIVE')
      .set('X-Mode', 'LIVE')
      .set('PayBridge-Mode', 'LIVE')
      .send(newPayment())
      .expect(201);
    const viaBody = await request(server())
      .post('/api/payments')
      .set(bearer(key))
      .send({ ...newPayment(), mode: 'LIVE', livemode: true })
      .expect((res) => {
        // Unknown body keys are rejected or ignored; either way not Live.
        expect([201, 400]).toContain(res.status);
      });

    const ids = [viaHeaderAndQuery.body.id as string];
    if (viaBody.status === 201) ids.push(viaBody.body.id as string);
    const rows = await prisma.payment.findMany({ where: { id: { in: ids } } });
    expect(rows.map((p) => p.mode)).toEqual(ids.map(() => 'TEST'));
  });
});

describe('legacy keys made before Modes', () => {
  it('a pb_live_ API Key keeps working as Live', async () => {
    // Inserted the way rows existed before ticket 01: no Mode given.
    const key = `pb_live_${randomBytes(32).toString('base64url')}`;
    await prisma.$executeRaw`
      INSERT INTO iam_api_keys (id, organization_id, label, prefix, key_hash)
      VALUES (${randomUUID()}::uuid, ${DEFAULT_ORGANIZATION_ID}::uuid, 'Old', ${key.slice(0, 16)}, ${hashApiKey(key)})`;

    const created = await request(server())
      .post('/api/payments')
      .set(bearer(key))
      .send(newPayment())
      .expect(201);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: created.body.id as string },
    });
    expect(payment.mode).toBe('LIVE');
  });

  it('a pb_pk_ Publishable Key keeps working as Live, even when it reads like pb_pk_test_', async () => {
    const key = `pb_pk_test_${randomBytes(20).toString('base64url')}`;
    await prisma.$executeRaw`
      INSERT INTO iam_publishable_keys (id, organization_id, label, key, allowed_origins, updated_at)
      VALUES (${randomUUID()}::uuid, ${DEFAULT_ORGANIZATION_ID}::uuid, 'Old', ${key}, ${[SHOP_ORIGIN]}, now())`;
    const planId = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID);

    const started = await request(server())
      .post('/api/checkout/payments')
      .set(bearer(key))
      .set('Origin', SHOP_ORIGIN)
      .send({ pricingPlanId: planId, sessionToken: SESSION })
      .expect(201);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: started.body.id as string },
    });
    expect(payment.mode).toBe('LIVE');
  });
});

describe('the checkout endpoints', () => {
  const as = (key: string) => ({
    get: (path: string) =>
      request(server()).get(path).set(bearer(key)).set('Origin', SHOP_ORIGIN),
    post: (path: string, body: object) =>
      request(server())
        .post(path)
        .set(bearer(key))
        .set('Origin', SHOP_ORIGIN)
        .send(body),
  });

  async function pricingTableIn(scope: OrganizationScope, planId: string) {
    const table = await checkoutRepos.pricingTables.create(scope, {
      id: randomUUID(),
      name: 'Plans',
      planIds: [planId],
      recommendedPlanId: null,
      mainColor: '#112233',
      theme: 'light' as const,
      language: 'en' as const,
      buttonText: 'Buy',
      updatedBy: actor,
      at: new Date(),
    });
    return table.id;
  }

  /** What a refusal says; an other-Mode row must get the same as a missing one. */
  const answer = (res: request.Response) => ({
    status: res.status,
    code: res.body.code as unknown,
    details: res.body.details as unknown,
  });

  it('start Test Payments and PaymentTransactions with a Test key', async () => {
    const { key } = await createPublishableKey(
      prisma,
      undefined,
      [SHOP_ORIGIN],
      'TEST',
    );
    const planId = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID, {
      mode: 'TEST',
    });
    const tableId = await pricingTableIn(testScope, planId);

    await as(key).get(`/api/checkout/pricing-tables/${tableId}`).expect(200);
    const started = await as(key)
      .post('/api/checkout/payments', {
        pricingPlanId: planId,
        sessionToken: SESSION,
      })
      .expect(201);
    const paymentId = started.body.id as string;
    await as(key)
      .post(`/api/checkout/payments/${paymentId}/attempts`, {
        gatewayId: 'fake',
        returnUrl: RETURN_URL,
      })
      .expect(201);
    await as(key).get(`/api/checkout/payments/${paymentId}`).expect(200);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { transactions: true },
    });
    expect(payment.mode).toBe('TEST');
    expect(payment.transactions.map((a) => a.mode)).toEqual(['TEST']);
  });

  it.each([
    ['a Test key', 'TEST', 'LIVE'],
    ['a Live key', 'LIVE', 'TEST'],
  ] as const)(
    "treat the other Mode's rows as missing for %s on every endpoint",
    async (_name, keyMode, otherMode) => {
      const otherScope = otherMode === 'TEST' ? testScope : defaultScope;
      const owner = await createPublishableKey(
        prisma,
        undefined,
        [SHOP_ORIGIN],
        otherMode,
      );
      const caller = await createPublishableKey(
        prisma,
        undefined,
        [SHOP_ORIGIN],
        keyMode,
      );
      const planId = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID, {
        mode: otherMode,
      });
      const tableId = await pricingTableIn(otherScope, planId);
      const started = await as(owner.key)
        .post('/api/checkout/payments', {
          pricingPlanId: planId,
          sessionToken: SESSION,
        })
        .expect(201);
      const paymentId = started.body.id as string;
      const missing = randomUUID();

      // A Pricing Table in the other Mode is unavailable like a missing one;
      // only its developer reason names the Mode mismatch (ticket 08).
      const table = answer(
        await as(caller.key).get(`/api/checkout/pricing-tables/${tableId}`),
      );
      expect(table).toEqual({
        ...answer(
          await as(caller.key).get(`/api/checkout/pricing-tables/${missing}`),
        ),
        details: { reason: 'PRICING_TABLE_MODE_MISMATCH' },
      });

      const pairs: [request.Test, request.Test][] = [
        [
          as(caller.key).post('/api/checkout/payments', {
            pricingPlanId: planId,
            sessionToken: SESSION,
          }),
          as(caller.key).post('/api/checkout/payments', {
            pricingPlanId: missing,
            sessionToken: SESSION,
          }),
        ],
        [
          as(caller.key).get(`/api/checkout/payments/${paymentId}`),
          as(caller.key).get(`/api/checkout/payments/${missing}`),
        ],
        [
          as(caller.key).post(`/api/checkout/payments/${paymentId}/attempts`, {
            gatewayId: 'fake',
            returnUrl: RETURN_URL,
          }),
          as(caller.key).post(`/api/checkout/payments/${missing}/attempts`, {
            gatewayId: 'fake',
            returnUrl: RETURN_URL,
          }),
        ],
      ];
      for (const [otherModeRow, nowhere] of pairs) {
        const a = answer(await otherModeRow);
        expect(a.status).toBeGreaterThanOrEqual(400);
        expect(a).toEqual(answer(await nowhere));
      }

      const payment = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
        include: { transactions: true },
      });
      expect(payment.transactions).toEqual([]);
      expect(await prisma.payment.count({ where: { mode: keyMode } })).toBe(0);
    },
  );
});

describe('allowed origins per Mode (production rules)', () => {
  const LOCAL = ['http://localhost:4321', 'http://127.0.0.1:9999'];

  /** The Pricing Table endpoint answers a refused origin as "unavailable". */
  function expectOriginRefused(res: request.Response) {
    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({ reason: 'ORIGIN_NOT_ALLOWED' });
  }

  async function tableFor(mode: 'TEST' | 'LIVE') {
    const scope = mode === 'TEST' ? testScope : defaultScope;
    const planId = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID, {
      mode,
    });
    return checkoutRepos.pricingTables
      .create(scope, {
        id: randomUUID(),
        name: 'Plans',
        planIds: [planId],
        recommendedPlanId: null,
        mainColor: '#112233',
        theme: 'light',
        language: 'en',
        buttonText: 'Buy',
        updatedBy: actor,
        at: new Date(),
      })
      .then((t) => t.id);
  }

  it.each(LOCAL)(
    'a Test key is accepted from %s without listing it',
    async (origin) => {
      const created = await createPublishableKeyIn(testScope);
      const tableId = await tableFor('TEST');

      await request(server())
        .get(`/api/checkout/pricing-tables/${tableId}`)
        .set(bearer(created.key))
        .set('Origin', origin)
        .expect(200);
    },
  );

  it('a Test key may list local origins', async () => {
    const created = await createPublishableKeyIn(testScope, [
      'http://localhost:5173',
    ]);

    expect(created.allowedOrigins).toEqual(['http://localhost:5173']);
    await moduleRef
      .get(SetPublishableKeyOrigins)
      .execute(testScope, created.id, ['http://127.0.0.1:8080'], actor);
  });

  it.each(LOCAL)('a Live key is refused from %s', async (origin) => {
    const created = await createPublishableKeyIn(defaultScope);
    const tableId = await tableFor('LIVE');

    const res = await request(server())
      .get(`/api/checkout/pricing-tables/${tableId}`)
      .set(bearer(created.key))
      .set('Origin', origin);
    expectOriginRefused(res);
  });

  it('a Live key may list only https origins', async () => {
    await expect(
      createPublishableKeyIn(defaultScope, ['http://localhost:5173']),
    ).rejects.toBeInstanceOf(InvalidAllowedOriginsError);
    const created = await createPublishableKeyIn(defaultScope);
    await expect(
      moduleRef
        .get(SetPublishableKeyOrigins)
        .execute(defaultScope, created.id, ['http://127.0.0.1:8080'], actor),
    ).rejects.toBeInstanceOf(InvalidAllowedOriginsError);
  });

  it('a Test key still refuses other public origins', async () => {
    const created = await createPublishableKeyIn(testScope);
    const tableId = await tableFor('TEST');

    const res = await request(server())
      .get(`/api/checkout/pricing-tables/${tableId}`)
      .set(bearer(created.key))
      .set('Origin', 'https://evil.example.com');
    expectOriginRefused(res);
  });
});

describe('a suspended Organization', () => {
  it.each(['TEST', 'LIVE'] as const)(
    'has its %s keys refused',
    async (mode) => {
      const apiKey = await createApiKey(prisma, undefined, 'Key', mode);
      const { key } = await createPublishableKey(
        prisma,
        undefined,
        [SHOP_ORIGIN],
        mode,
      );
      const planId = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID, {
        mode,
      });
      await prisma.organization.update({
        where: { id: DEFAULT_ORGANIZATION_ID },
        data: { status: 'SUSPENDED' },
      });

      const api = await request(server())
        .post('/api/payments')
        .set(bearer(apiKey))
        .send(newPayment())
        .expect(401);
      expect(api.body.code).toBe('INVALID_API_KEY');
      const checkout = await request(server())
        .post('/api/checkout/payments')
        .set(bearer(key))
        .set('Origin', SHOP_ORIGIN)
        .send({ pricingPlanId: planId, sessionToken: SESSION })
        .expect(422);
      expect(checkout.body).toMatchObject({
        code: 'CHECKOUT_UNAVAILABLE',
        details: { reason: 'ORGANIZATION_SUSPENDED' },
      });
      expect(await prisma.payment.count()).toBe(0);
    },
  );
});

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { MODE_HEADER } from '../../src/common/principal/principal.js';
import { FakeGatewayPlugin } from '../../src/gateways/fake/fake-gateway.plugin.js';
import { fakeGatewayFactory } from '../../src/gateways/fake/fake-gateway.plugin.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import {
  fixedPlugin,
  registration,
} from '../../src/payment-core/port/gateway-plugin-factory.js';
import { GATEWAY_PLUGINS } from '../../src/payment-core/port/gateway-plugins.token.js';
import { pricingPlanSchema } from '../contract/console/pricing-plans.js';
import { pricingTableSchema } from '../contract/console/pricing-tables.js';
import { bearer } from '../setup/api-keys.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Ticket 08 (Test Mode): "Copy to Live" for Test Pricing Plans and Pricing
// Tables, and an Embedded Checkout whose Publishable Key and Pricing Table
// are in different Modes. Over HTTP on real PostgreSQL.
//
// `sandbox` stands in for a gateway that runs in Test only (like the Test
// Gateway): its factory declares `modes: ['test']`.

const prisma = createTestPrismaClient();
let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GATEWAY_PLUGINS)
    .useValue([
      registration(fakeGatewayFactory, undefined),
      fixedPlugin(new FakeGatewayPlugin({ gatewayId: 'sandbox' }), ['test']),
    ])
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const PLANS = '/internal/pricing-plans';
const TABLES = '/internal/pricing-tables';
const SHOP = 'https://shop.example.com';

type Mode = 'live' | 'test';

/** One signed-in Organization Admin, looking at either Mode. */
interface Admin {
  get(mode: Mode, path: string): request.Test;
  post(mode: Mode, path: string): request.Test;
  delete(mode: Mode, path: string): request.Test;
}

function inMode(http: SignedInHttp): Admin {
  return {
    get: (mode, path) => http.get(path).set(MODE_HEADER, mode),
    post: (mode, path) => http.post(path).set(MODE_HEADER, mode),
    delete: (mode, path) => http.delete(path).set(MODE_HEADER, mode),
  };
}

let admin: Admin;
beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.publishableKey.deleteMany();
  admin = inMode(
    await signedInHttp(app, prisma, { role: 'ORGANIZATION_ADMIN' }),
  );
});

const planBody = (name: string, extra: object = {}) => ({
  name,
  description: `${name} plan`,
  features: [{ text: 'Email support', included: true }],
  amount: '199000',
  allowedGatewayIds: ['fake'],
  successUrl: 'https://shop.example/thanks',
  cancelUrl: 'https://shop.example/pricing',
  expiryMinutes: 60,
  ...extra,
});

async function createPlan(
  mode: Mode,
  name: string,
  extra: object = {},
): Promise<string> {
  const res = await admin
    .post(mode, PLANS)
    .send(planBody(name, extra))
    .expect(201);
  return res.body.id as string;
}

const look = {
  mainColor: '#4f46e5',
  theme: 'dark',
  language: 'en',
  buttonText: 'Buy now',
};

async function createTable(
  mode: Mode,
  planIds: string[],
  extra: object = {},
): Promise<string> {
  const res = await admin
    .post(mode, TABLES)
    .send({ name: 'Home page', planIds, ...look, ...extra })
    .expect(201);
  return res.body.id as string;
}

describe('copying a Test Pricing Plan to Live', () => {
  it('creates a new Live Pricing Plan with the same terms', async () => {
    const id = await createPlan('test', 'Pro');

    const res = await admin
      .post('test', `${PLANS}/${id}/copy-to-live`)
      .expect(201);
    pricingPlanSchema.parse(res.body);
    expect(res.body.id).not.toBe(id);
    expect(res.body).toMatchObject({ ...planBody('Pro'), status: 'ACTIVE' });

    const live = await admin.get('live', PLANS).expect(200);
    expect(live.body.items.map((p: { id: string }) => p.id)).toEqual([
      res.body.id,
    ]);
    const test = await admin.get('test', PLANS).expect(200);
    expect(test.body.items.map((p: { id: string }) => p.id)).toEqual([id]);
  });

  it('drops allowed PaymentGateways that cannot run in Live', async () => {
    const id = await createPlan('test', 'Pro', {
      allowedGatewayIds: ['sandbox', 'fake'],
    });

    const res = await admin
      .post('test', `${PLANS}/${id}/copy-to-live`)
      .expect(201);
    expect(res.body.allowedGatewayIds).toEqual(['fake']);
    const test = await admin.get('test', `${PLANS}/${id}`).expect(200);
    expect(test.body.allowedGatewayIds).toEqual(['sandbox', 'fake']);
  });

  it('refuses a Pricing Plan whose allowed PaymentGateways all run in Test only', async () => {
    // An empty list would allow every gateway: the copy would widen it.
    const id = await createPlan('test', 'Pro', {
      allowedGatewayIds: ['sandbox'],
    });

    const res = await admin
      .post('test', `${PLANS}/${id}/copy-to-live`)
      .expect(409);
    expect(res.body).toMatchObject({
      code: 'COPY_TO_LIVE_NO_LIVE_GATEWAYS',
      details: { pricingPlanId: id },
    });
    expect(res.body.message).toMatch(/cannot run in Live/);
    expect((await admin.get('live', PLANS).expect(200)).body.items).toEqual([]);
  });

  it('copies a Pricing Plan that allows every PaymentGateway as it is', async () => {
    const id = await createPlan('test', 'Pro', { allowedGatewayIds: [] });
    const res = await admin
      .post('test', `${PLANS}/${id}/copy-to-live`)
      .expect(201);
    expect(res.body.allowedGatewayIds).toEqual([]);
  });

  it('keeps the copy and the original independent', async () => {
    const id = await createPlan('test', 'Pro');
    const copy = (
      await admin.post('test', `${PLANS}/${id}/copy-to-live`).expect(201)
    ).body.id as string;

    await admin
      .post('test', `${PLANS}/${id}`)
      .send(planBody('Pro (test)', { amount: '1000' }))
      .expect(200);
    await admin.post('live', `${PLANS}/${copy}/archive`).expect(200);

    const live = await admin.get('live', `${PLANS}/${copy}`).expect(200);
    expect(live.body).toMatchObject({
      name: 'Pro',
      amount: '199000',
      status: 'ARCHIVED',
    });
    const test = await admin.get('test', `${PLANS}/${id}`).expect(200);
    expect(test.body).toMatchObject({
      name: 'Pro (test)',
      amount: '1000',
      status: 'ACTIVE',
    });
  });

  it('copies again each time it is asked', async () => {
    const id = await createPlan('test', 'Pro');
    await admin.post('test', `${PLANS}/${id}/copy-to-live`).expect(201);
    await admin.post('test', `${PLANS}/${id}/copy-to-live`).expect(201);
    const live = await admin.get('live', PLANS).expect(200);
    expect(live.body.items).toHaveLength(2);
  });

  it('never copies Live → Test', async () => {
    const id = await createPlan('live', 'Pro');

    const res = await admin
      .post('live', `${PLANS}/${id}/copy-to-live`)
      .expect(400);
    expect(res.body.code).toBe('COPY_TO_LIVE_NEEDS_TEST_MODE');
    // Seen from Test, a Live Pricing Plan does not exist.
    await admin.post('test', `${PLANS}/${id}/copy-to-live`).expect(404);
    expect(
      (await admin.get('live', PLANS).expect(200)).body.items,
    ).toHaveLength(1);
    expect((await admin.get('test', PLANS).expect(200)).body.items).toEqual([]);
  });

  it('is for an Organization Admin only', async () => {
    const id = await createPlan('test', 'Pro');
    const operator = inMode(
      await signedInHttp(app, prisma, { role: 'OPERATOR' }),
    );
    await operator.post('test', `${PLANS}/${id}/copy-to-live`).expect(403);
    expect((await admin.get('live', PLANS).expect(200)).body.items).toEqual([]);
  });
});

describe('copying a Test Pricing Table to Live', () => {
  it('creates a Live Pricing Table showing Live copies of its Pricing Plans', async () => {
    const basic = await createPlan('test', 'Basic');
    const pro = await createPlan('test', 'Pro', {
      allowedGatewayIds: ['sandbox', 'fake'],
    });
    const id = await createTable('test', [pro, basic], {
      recommendedPlanId: pro,
    });

    const res = await admin
      .post('test', `${TABLES}/${id}/copy-to-live`)
      .expect(201);
    pricingTableSchema.parse(res.body);
    expect(res.body).toMatchObject({ name: 'Home page', ...look });
    expect(res.body.id).not.toBe(id);

    const livePlans = (await admin.get('live', PLANS).expect(200)).body
      .items as { id: string; name: string; allowedGatewayIds: string[] }[];
    const byName = new Map(livePlans.map((p) => [p.name, p]));
    expect([...byName.keys()].sort()).toEqual(['Basic', 'Pro']);
    expect(res.body.planIds).toEqual([
      byName.get('Pro')!.id,
      byName.get('Basic')!.id,
    ]);
    expect(res.body.recommendedPlanId).toBe(byName.get('Pro')!.id);
    expect(byName.get('Pro')!.allowedGatewayIds).toEqual(['fake']);

    const tables = await admin.get('live', TABLES).expect(200);
    expect(tables.body.items.map((t: { id: string }) => t.id)).toEqual([
      res.body.id,
    ]);
    const test = await admin.get('test', `${TABLES}/${id}`).expect(200);
    expect(test.body.planIds).toEqual([pro, basic]);
  });

  it('refuses the whole Pricing Table when one of its Pricing Plans has no Live gateway', async () => {
    const basic = await createPlan('test', 'Basic');
    const testOnly = await createPlan('test', 'Sandbox', {
      allowedGatewayIds: ['sandbox'],
    });
    const id = await createTable('test', [basic, testOnly]);

    const res = await admin
      .post('test', `${TABLES}/${id}/copy-to-live`)
      .expect(409);
    expect(res.body).toMatchObject({
      code: 'COPY_TO_LIVE_NO_LIVE_GATEWAYS',
      details: { pricingPlanId: testOnly },
    });
    expect((await admin.get('live', PLANS).expect(200)).body.items).toEqual([]);
    expect((await admin.get('live', TABLES).expect(200)).body.items).toEqual(
      [],
    );
  });

  it('reuses a Pricing Plan that already has a Live copy', async () => {
    const basic = await createPlan('test', 'Basic');
    const pro = await createPlan('test', 'Pro');
    const proLive = (
      await admin.post('test', `${PLANS}/${pro}/copy-to-live`).expect(201)
    ).body.id as string;
    const id = await createTable('test', [basic, pro]);

    const res = await admin
      .post('test', `${TABLES}/${id}/copy-to-live`)
      .expect(201);
    expect(res.body.planIds[1]).toBe(proLive);
    expect(
      (await admin.get('live', PLANS).expect(200)).body.items,
    ).toHaveLength(2);

    // A second copy of the table copies no Pricing Plan again.
    await admin.post('test', `${TABLES}/${id}/copy-to-live`).expect(201);
    expect(
      (await admin.get('live', PLANS).expect(200)).body.items,
    ).toHaveLength(2);
    expect(
      (await admin.get('live', TABLES).expect(200)).body.items,
    ).toHaveLength(2);
  });

  it('keeps the copy and the original independent', async () => {
    const basic = await createPlan('test', 'Basic');
    const pro = await createPlan('test', 'Pro');
    const id = await createTable('test', [basic]);
    const copy = (
      await admin.post('test', `${TABLES}/${id}/copy-to-live`).expect(201)
    ).body;

    await admin
      .post('test', `${TABLES}/${id}`)
      .send({ name: 'Test page', planIds: [pro], ...look })
      .expect(200);

    const live = await admin.get('live', `${TABLES}/${copy.id}`).expect(200);
    expect(live.body).toMatchObject({
      name: 'Home page',
      planIds: copy.planIds,
    });
  });

  it('never copies Live → Test', async () => {
    const id = await createTable('live', [await createPlan('live', 'Basic')]);
    const res = await admin
      .post('live', `${TABLES}/${id}/copy-to-live`)
      .expect(400);
    expect(res.body.code).toBe('COPY_TO_LIVE_NEEDS_TEST_MODE');
    await admin.post('test', `${TABLES}/${id}/copy-to-live`).expect(404);
  });
});

describe('an Embedded Checkout with a Publishable Key and Pricing Table in different Modes', () => {
  async function createKey(mode: Mode): Promise<string> {
    const res = await admin
      .post(mode, '/internal/publishable-keys')
      .send({ label: 'Website', allowedOrigins: [SHOP] })
      .expect(201);
    return res.body.key as string;
  }

  const read = (key: string, id: string) =>
    request(app.getHttpServer())
      .get(`/api/checkout/pricing-tables/${id}`)
      .set('Origin', SHOP)
      .set(bearer(key));

  function expectUnavailable(
    res: { status: number; body: Record<string, unknown> },
    reason: string,
  ) {
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      code: 'CHECKOUT_UNAVAILABLE',
      message: 'Payment is not available right now',
      details: { reason },
    });
  }

  it('shows the table as unavailable, naming the Mode mismatch', async () => {
    const liveTable = await createTable('live', [
      await createPlan('live', 'Basic'),
    ]);
    const testTable = await createTable('test', [
      await createPlan('test', 'Basic'),
    ]);
    const liveKey = await createKey('live');
    const testKey = await createKey('test');

    await read(liveKey, liveTable).expect(200);
    await read(testKey, testTable).expect(200);
    expectUnavailable(
      await read(testKey, liveTable),
      'PRICING_TABLE_MODE_MISMATCH',
    );
    expectUnavailable(
      await read(liveKey, testTable),
      'PRICING_TABLE_MODE_MISMATCH',
    );
  });

  it('shows a deleted table as not found in either Mode', async () => {
    const testTable = await createTable('test', [
      await createPlan('test', 'Basic'),
    ]);
    const liveKey = await createKey('live');
    await admin.delete('test', `${TABLES}/${testTable}`).expect(200);
    expectUnavailable(
      await read(liveKey, testTable),
      'PRICING_TABLE_NOT_FOUND',
    );
  });
});

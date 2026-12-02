import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import {
  pricingPlanDetailSchema,
  pricingPlanSchema,
} from '../contract/console/pricing-plans.js';
import { bearer } from '../setup/api-keys.js';
import { createPublishableKey, SHOP_ORIGIN } from '../setup/checkout.js';
import { createOrganization } from '../setup/organizations.js';
import { connectFakeGateway, resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 04: an agent creates, updates and archives Test Pricing
// Plans, recorded under its key and the key's creator (ADRs 0013 and 0014).
// Over HTTP on real PostgreSQL.

const prisma = createTestPrismaClient();
let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const PLANS = '/api/agent/pricing-plans';
const CONSOLE_PLANS = '/internal/pricing-plans';
const LABEL = 'Agent Cursor dev (created by Test ORGANIZATION_ADMIN)';

let organizationId: string;
let admin: SignedInHttp;
let agentKey: { id: string; key: string };
beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  organizationId = await createOrganization(prisma);
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  agentKey = created.body as { id: string; key: string };
});

const proPlan = () => ({
  name: 'Pro',
  description: 'For growing teams',
  features: [
    { text: 'Unlimited projects', included: true },
    { text: 'Priority support', included: false },
  ],
  amount: '250000',
});

const asAgent = {
  get: (path: string) =>
    request(app.getHttpServer()).get(path).set(bearer(agentKey.key)),
  post: (path: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(path)
      .set(bearer(agentKey.key))
      .send(body),
  delete: (path: string) =>
    request(app.getHttpServer()).delete(path).set(bearer(agentKey.key)),
};

async function createAsAgent(): Promise<string> {
  const res = await asAgent.post(PLANS, proPlan()).expect(201);
  return res.body.id as string;
}

/** A Pricing Plan as the Console shows it in `mode`. */
async function inConsole(id: string, mode: 'test' | 'live' = 'test') {
  const res = await admin
    .get(`${CONSOLE_PLANS}/${id}`)
    .set('X-Mode', mode)
    .expect(200);
  return res.body;
}

const writtenByAgent = () => ({
  userId: admin.user.id,
  role: 'ORGANIZATION_ADMIN',
  name: 'Test ORGANIZATION_ADMIN',
  label: LABEL,
});

/** The stored audit columns: the Console's view does not show the key's id. */
async function auditColumns(id: string) {
  const row = await prisma.pricingPlan.findUniqueOrThrow({ where: { id } });
  return {
    apiKeyId: row.updatedByApiKeyId,
    apiKeyLabel: row.updatedByApiKeyLabel,
    creatorId: row.updatedByUserId,
  };
}

const recordedForAgent = () => ({
  apiKeyId: agentKey.id,
  apiKeyLabel: 'Cursor dev',
  creatorId: admin.user.id,
});

describe('creating a Pricing Plan with an Agent key', () => {
  it('creates a Test Pricing Plan with a name, description, features and Amount', async () => {
    const res = await asAgent.post(PLANS, proPlan()).expect(201);

    expect(res.body).toMatchObject({
      ...proPlan(),
      currency: 'VND',
      status: 'ACTIVE',
      updatedBy: writtenByAgent(),
    });
    pricingPlanSchema.parse(res.body);
    const listed = await asAgent.get(PLANS).expect(200);
    expect(listed.body.items).toEqual([res.body]);
    expect(await inConsole(res.body.id)).toMatchObject({
      ...proPlan(),
      updatedBy: writtenByAgent(),
    });
    expect(await auditColumns(res.body.id)).toEqual(recordedForAgent());
  });
});

describe('updating a Pricing Plan with an Agent key', () => {
  it('replaces the name, description, features and Amount of a plan a User made', async () => {
    const made = await admin
      .post(CONSOLE_PLANS)
      .set('X-Mode', 'test')
      .send({ name: 'Draft', amount: '100000' })
      .expect(201);
    const id = made.body.id as string;
    const edited = {
      name: 'Pro Max',
      description: 'For large teams',
      features: [{ text: 'Everything in Pro', included: true }],
      amount: '299000',
    };

    const res = await asAgent.post(`${PLANS}/${id}`, edited).expect(200);

    expect(res.body).toMatchObject({ id, ...edited });
    expect(await inConsole(id)).toMatchObject({
      ...edited,
      updatedBy: writtenByAgent(),
    });
    expect(await auditColumns(id)).toEqual(recordedForAgent());
  });

  it('refuses what the Console refuses, with the same error code', async () => {
    const id = await createAsAgent();

    for (const path of [PLANS, `${PLANS}/${id}`]) {
      const res = await asAgent
        .post(path, { ...proPlan(), amount: '12.5' })
        .expect(400);
      expect(res.body).toMatchObject({
        code: 'INVALID_PRICING_PLAN',
        details: { field: 'amount' },
      });
    }

    const listed = await asAgent.get(PLANS).expect(200);
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0].amount).toBe('250000');
  });
});

/** A Customer's browser starts a Test Payment for the Pricing Plan. */
async function startCheckout(publishableKey: string, pricingPlanId: string) {
  return request(app.getHttpServer())
    .post('/api/checkout/payments')
    .set(bearer(publishableKey))
    .set('Origin', SHOP_ORIGIN)
    .send({ pricingPlanId, sessionToken: 'session-token-0123456789abcdef' });
}

describe('archiving a Pricing Plan with an Agent key', () => {
  it('archives it, recorded under the Agent key', async () => {
    const made = await admin
      .post(CONSOLE_PLANS)
      .set('X-Mode', 'test')
      .send(proPlan())
      .expect(201);
    const id = made.body.id as string;

    const res = await asAgent.post(`${PLANS}/${id}/archive`).expect(200);

    expect(res.body).toMatchObject({
      id,
      status: 'ARCHIVED',
      pricingTables: [],
      updatedBy: writtenByAgent(),
    });
    pricingPlanDetailSchema.parse(res.body);
    expect(await inConsole(id)).toMatchObject({
      status: 'ARCHIVED',
      updatedBy: writtenByAgent(),
    });
    expect(await auditColumns(id)).toEqual(recordedForAgent());
  });

  it('archives a Pricing Plan that has Payments, which an agent cannot delete', async () => {
    const id = await createAsAgent();
    await connectFakeGateway(prisma, 'TEST');
    const { key } = await createPublishableKey(
      prisma,
      organizationId,
      [SHOP_ORIGIN],
      'TEST',
    );
    const started = await startCheckout(key, id);
    expect(started.status).toBe(201);

    const refused = await asAgent.delete(`${PLANS}/${id}`).expect(403);
    expect(refused.body.code).toBe('FORBIDDEN');
    await asAgent.post(`${PLANS}/${id}/archive`).expect(200);

    expect(await inConsole(id)).toMatchObject({ status: 'ARCHIVED' });
    const payment = await admin
      .get(`/internal/payments/${started.body.id}`)
      .set('X-Mode', 'test')
      .expect(200);
    expect(payment.body).toMatchObject({ id: started.body.id });
    expect((await startCheckout(key, id)).status).toBe(422);
  });
});

const NOT_OFFERED = /^An Agent key cannot do this\./;

async function livePlans() {
  const res = await admin.get(CONSOLE_PLANS).set('X-Mode', 'live').expect(200);
  return res.body.items as unknown[];
}

describe('an Agent key and what it must not change', () => {
  it('cannot change a Live Pricing Plan of the same Organization', async () => {
    const made = await admin
      .post(CONSOLE_PLANS)
      .set('X-Mode', 'live')
      .send(proPlan())
      .expect(201);
    const id = made.body.id as string;
    const before = await inConsole(id, 'live');

    for (const [path, body] of [
      [`${PLANS}/${id}`, { ...proPlan(), name: 'Hijacked', amount: '1' }],
      [`${PLANS}/${id}/archive`, {}],
    ] as const) {
      const res = await asAgent
        .post(`${path}?mode=live`, { ...body, mode: 'LIVE' })
        .set('X-Mode', 'live')
        .expect(404);
      expect(res.body.code).toBe('PRICING_PLAN_NOT_FOUND');
    }

    expect(await inConsole(id, 'live')).toEqual(before);
  });

  it('creates in Test Mode whatever the request says', async () => {
    const res = await asAgent
      .post(`${PLANS}?mode=live`, { ...proPlan(), mode: 'LIVE' })
      .set('X-Mode', 'live')
      .expect(201);

    await inConsole(res.body.id);
    expect(await livePlans()).toEqual([]);
  });

  it('is refused Copy to Live, restore and delete in plain words', async () => {
    const id = await createAsAgent();

    for (const call of [
      asAgent.post(`${PLANS}/${id}/copy-to-live`),
      asAgent.post(`${PLANS}/${id}/restore`),
      asAgent.delete(`${PLANS}/${id}`),
    ]) {
      const res = await call.expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
      expect(res.body.message).toMatch(NOT_OFFERED);
    }

    expect(await inConsole(id)).toMatchObject({ status: 'ACTIVE' });
    expect(await livePlans()).toEqual([]);
  });

  it('cannot change another Organization’s Test Pricing Plan', async () => {
    const stranger = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId: await createOrganization(prisma, 'Stranger'),
    });
    const made = await stranger
      .post(CONSOLE_PLANS)
      .set('X-Mode', 'test')
      .send(proPlan())
      .expect(201);
    const path = `${PLANS}/${made.body.id}`;

    await asAgent.post(path, { ...proPlan(), name: 'Hijacked' }).expect(404);
    await asAgent.post(`${path}/archive`).expect(404);

    const after = await stranger
      .get(`${CONSOLE_PLANS}/${made.body.id}`)
      .set('X-Mode', 'test')
      .expect(200);
    expect(after.body).toMatchObject({ name: 'Pro', status: 'ACTIVE' });
  });
});

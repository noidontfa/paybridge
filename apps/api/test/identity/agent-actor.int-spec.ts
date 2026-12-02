import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { ManagePricingPlans } from '../../src/checkout/application/use-cases/pricing-plans.js';
import { ManagePricingTables } from '../../src/checkout/application/use-cases/pricing-tables.js';
import { organizationScope } from '../../src/common/organization-scope.js';
import type { AgentActor } from '../../src/common/principal/actor.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import {
  CreatePublishableKey,
  RevokePublishableKey,
} from '../../src/identity/application/use-cases/publishable-keys.js';
import { ManageWebhookEndpoints } from '../../src/webhooks/application/use-cases/webhook-endpoints.js';
import { DEFAULT_ORGANIZATION_ID } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// ADR 0014: a change made with an Agent key is stored under the key and its
// creator, and the Console's reads show it that way. There is no agent route
// yet, so the writes go through the use cases the agent routes will reuse.

const prisma = createTestPrismaClient();
let app: INestApplication;
let moduleRef: TestingModule;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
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

const scope = organizationScope(DEFAULT_ORGANIZATION_ID, 'TEST');

let admin: SignedInHttp;
let agent: AgentActor;
beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.publishableKey.deleteMany();
  admin = await signedInHttp(app, prisma, { role: 'ORGANIZATION_ADMIN' });
  agent = {
    agentKey: { id: randomUUID(), label: 'Cursor dev' },
    createdBy: {
      userId: admin.user.id,
      role: 'ORGANIZATION_ADMIN',
      name: 'Jane',
    },
  };
});

const LABEL = 'Agent Cursor dev (created by Jane)';

const get = (path: string) => admin.get(path).set('X-Mode', 'test').expect(200);
const post = (path: string, body: object = {}) =>
  admin.post(path).set('X-Mode', 'test').send(body);

const planBody = { name: 'Pro', amount: '199000' };

describe('a Pricing Plan changed with an Agent key', () => {
  const PLANS = '/internal/pricing-plans';
  const createAsAgent = () =>
    moduleRef.get(ManagePricingPlans).create(scope, planBody, agent);

  it('is shown under the key and its creator', async () => {
    const plan = await createAsAgent();

    const { body } = await get(`${PLANS}/${plan.id}`);
    expect(body.updatedBy).toEqual({
      userId: admin.user.id,
      role: 'ORGANIZATION_ADMIN',
      name: 'Jane',
      label: LABEL,
    });
  });

  it("is the User's own change once a User edits it", async () => {
    const plan = await createAsAgent();

    await post(`${PLANS}/${plan.id}`, planBody).expect(200);

    const { body } = await get(`${PLANS}/${plan.id}`);
    expect(body.updatedBy).toMatchObject({
      userId: admin.user.id,
      label: null,
    });
  });
});

describe('a Pricing Table changed with an Agent key', () => {
  it('is shown under the key and its creator', async () => {
    const plan = await moduleRef
      .get(ManagePricingPlans)
      .create(scope, planBody, agent);
    const table = await moduleRef.get(ManagePricingTables).create(
      scope,
      {
        name: 'Website',
        planIds: [plan.id],
        mainColor: '#4f46e5',
        theme: 'light',
        language: 'en',
        buttonText: 'Buy',
      },
      agent,
    );

    const { body } = await get(`/internal/pricing-tables/${table.id}`);
    expect(body.updatedBy).toEqual({
      userId: admin.user.id,
      role: 'ORGANIZATION_ADMIN',
      name: 'Jane',
      label: LABEL,
    });
  });
});

describe('a Publishable Key changed with an Agent key', () => {
  const KEYS = '/internal/publishable-keys';
  const createAsAgent = () =>
    moduleRef
      .get(CreatePublishableKey)
      .execute(
        scope,
        { label: 'Local site', allowedOrigins: ['http://localhost:3000'] },
        agent,
      );
  const writer = { name: 'Jane', role: 'ORGANIZATION_ADMIN', label: LABEL };

  it('is shown as created and revoked under the key and its creator', async () => {
    const key = await createAsAgent();
    await moduleRef.get(RevokePublishableKey).execute(scope, key.id, agent);

    const { body } = await get(KEYS);
    expect(body.items[0]).toMatchObject({
      createdBy: writer,
      updatedBy: writer,
    });
  });

  it('keeps its Agent creator when a User revokes it', async () => {
    const key = await createAsAgent();

    await post(`${KEYS}/${key.id}/revoke`).expect(200);

    const { body } = await get(KEYS);
    expect(body.items[0].createdBy).toEqual(writer);
    expect(body.items[0].updatedBy.label).toBe('Test ORGANIZATION_ADMIN');
  });
});

describe('a Webhook Endpoint changed with an Agent key', () => {
  const ENDPOINTS = '/internal/webhook-endpoints';
  const createAsAgent = () =>
    moduleRef.get(ManageWebhookEndpoints).create(
      scope,
      {
        url: 'https://erp.example.com/paybridge',
        eventKinds: ['payment.succeeded'],
      },
      agent,
    );

  it('is shown under the key and its creator', async () => {
    const { endpoint } = await createAsAgent();

    const { body } = await get(ENDPOINTS);
    expect(body.items[0]).toMatchObject({
      id: endpoint.id,
      updatedBy: { name: 'Jane', role: 'ORGANIZATION_ADMIN', label: LABEL },
    });
  });

  it("is the User's own change once a User edits it", async () => {
    const { endpoint } = await createAsAgent();

    await post(`${ENDPOINTS}/${endpoint.id}`, {
      eventKinds: ['payment.expired'],
    }).expect(200);

    const { body } = await get(ENDPOINTS);
    expect(body.items[0].updatedBy.label).toBeNull();
  });

  // A deleted endpoint is hidden from every read, so look at the row.
  it('records the deletion under the key and its creator', async () => {
    const endpoints = moduleRef.get(ManageWebhookEndpoints);
    const { endpoint } = await createAsAgent();
    await post(`${ENDPOINTS}/${endpoint.id}`, {
      eventKinds: ['payment.expired'],
    }).expect(200);

    await endpoints.delete(scope, endpoint.id, agent);

    await expect(
      prisma.webhookEndpoint.findUniqueOrThrow({ where: { id: endpoint.id } }),
    ).resolves.toMatchObject({
      updatedByUserId: admin.user.id,
      updatedByApiKeyId: agent.agentKey.id,
      updatedByApiKeyLabel: 'Cursor dev',
    });
  });
});

import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { v7 } from 'uuid';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { PaymentService } from '../../src/payment-core/application/payment.service.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { TransactionRunner } from '../../src/payment-core/domain/repositories/transaction-runner.js';
import { organizationScope } from '../../src/payment-core/domain/value-objects/organization-scope.js';
import { ProvisionTestGateway } from '../../src/payment-core/application/use-cases/provision-test-gateway.js';
import { bearer } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { connectFakeGateway, resetDatabase } from '../setup/reset-db.js';
import { discoverRoutes, isAgentRoute } from '../setup/routes.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Users are not exposed to agents (spec "Agent-facing surface"): no agent
// answer carries a User's id, Role or name, whoever made or changed what it
// shows. The Console still names them (ADR 0014).

const prisma = createTestPrismaClient();
let moduleRef: TestingModule;
let app: INestApplication;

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

const look = {
  mainColor: '#4f46e5',
  theme: 'light',
  language: 'en',
  buttonText: 'Buy now',
};
const SHOP = 'https://shop.example.com';

let organizationId: string;
let admin: SignedInHttp;
let platform: SignedInHttp;
let agentKey: string;
/** What a Super Admin and the Organization Admin made in Test Mode. */
let made: {
  planId: string;
  tableId: string;
  publishableKeyId: string;
  paymentId: string;
  deliveryId: string;
};

beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  organizationId = await createOrganization(prisma);
  await moduleRef.get(ProvisionTestGateway).forOrganization(organizationId);
  await connectFakeGateway(prisma, 'TEST');
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  platform = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  agentKey = created.body.key as string;
  made = await seed();
});

const asPlatform = (path: string, body: object) =>
  platform
    .post(path)
    .set('X-Mode', 'test')
    .set('X-Organization-Id', organizationId)
    .send(body);

async function seed() {
  const plan = await asPlatform('/internal/pricing-plans', {
    name: 'Pro',
    amount: '250000',
  }).expect(201);
  const planId = plan.body.id as string;
  const table = await asPlatform('/internal/pricing-tables', {
    name: 'Home',
    planIds: [planId],
    ...look,
  }).expect(201);
  const publishableKey = await asPlatform('/internal/publishable-keys', {
    label: 'Site',
    allowedOrigins: [SHOP],
  }).expect(201);
  const revoked = await asPlatform('/internal/publishable-keys', {
    label: 'Old',
    allowedOrigins: [SHOP],
  }).expect(201);
  await asPlatform(
    `/internal/publishable-keys/${revoked.body.id}/revoke`,
    {},
  ).expect(200);
  const endpoint = await asPlatform('/internal/webhook-endpoints', {
    url: 'https://shop.example.com/hooks',
    eventKinds: ['payment.succeeded'],
  }).expect(201);
  const deliveryId = await resentDelivery(endpoint.body.id as string);
  const paymentId = await resolvedReview();
  return {
    planId,
    tableId: table.body.id as string,
    publishableKeyId: publishableKey.body.id as string,
    paymentId,
    deliveryId,
  };
}

/** A delivery with one attempt a Super Admin asked for. */
async function resentDelivery(endpointId: string): Promise<string> {
  const id = v7();
  const at = new Date('2026-11-20T10:00:00.000Z');
  const row = { organizationId, mode: 'TEST' } as const;
  await prisma.webhookDelivery.create({
    data: {
      id,
      ...row,
      endpointId,
      eventId: v7(),
      eventKind: 'payment.succeeded',
      eventCreatedAt: at,
      paymentId: v7(),
      payload: {},
      status: 'SUCCEEDED',
      attempts: 1,
      createdAt: at,
    },
  });
  await prisma.webhookDeliveryAttempt.create({
    data: {
      id: v7(),
      ...row,
      deliveryId: id,
      attemptedAt: at,
      succeeded: true,
      httpStatus: 200,
      durationMs: 12,
      triggeredByUserId: platform.user.id,
      triggeredByRole: 'SUPER_ADMIN',
      triggeredByName: 'Test SUPER_ADMIN',
    },
  });
  return id;
}

/** A Payment whose Review the Organization Admin resolved. */
async function resolvedReview(): Promise<string> {
  const scope = organizationScope(organizationId, 'TEST');
  const { payment } = await moduleRef.get(PaymentService).createPayment(scope, {
    amount: '150000',
    currency: 'VND',
    upstreamReference: `order-${newId()}`,
  });
  const attemptId = newId();
  await moduleRef.get(TransactionRunner).run(async (tx) => {
    await tx.payments.createAttempt(scope, {
      id: attemptId,
      paymentId: payment.id,
      gatewayId: 'fake',
      status: 'REQUIRES_REVIEW',
    });
    await tx.payments.updateAttempt(scope, attemptId, {
      reviewReason: 'AMBIGUOUS_PROVIDER_STATUS',
      reviewOpenedAt: new Date('2020-05-01T10:00:00.000Z'),
    });
  });
  await admin
    .post(`/internal/payments/${payment.id}/review-resolution`)
    .set('X-Mode', 'test')
    .send({ attemptId, note: 'checked with the provider', status: 'FAILED' })
    .expect(200);
  return payment.id;
}

const asAgent = (
  method: 'get' | 'post',
  path: string,
  body?: object,
): request.Test => {
  const call = request(app.getHttpServer())[method](path).set(bearer(agentKey));
  return body ? call.send(body) : call;
};

const WRITER_FIELD =
  /"(userId|role|updatedBy|createdBy|revokedBy|triggeredBy|rolledBy)"/;

function expectNoUser(body: unknown, where: string) {
  const text = JSON.stringify(body);
  expect(text, where).not.toMatch(WRITER_FIELD);
  for (const { user } of [admin, platform]) {
    for (const secret of [
      user.id,
      user.email,
      `Test ${user.role}`,
      user.role,
    ]) {
      expect(text, where).not.toContain(secret);
    }
  }
  expect(text, where).not.toContain('Super Admin (PayBridge)');
}

/** A request for each agent route that reads, by controller method. */
const reads = (): Record<string, string> => ({
  'AgentSetupStatusController.read': '/api/agent/setup-status',
  'AgentPricingPlansController.list': '/api/agent/pricing-plans',
  'AgentPricingTablesController.list': '/api/agent/pricing-tables',
  'AgentCheckoutSnippetController.snippet': `/api/agent/pricing-tables/${made.tableId}/snippet?publishableKeyId=${made.publishableKeyId}`,
  'AgentPublishableKeysController.list': '/api/agent/publishable-keys',
  'AgentWebhookEndpointsController.list': '/api/agent/webhook-endpoints',
  'AgentWebhookDeliveriesController.list': '/api/agent/webhook-deliveries',
  'AgentWebhookDeliveriesController.get': `/api/agent/webhook-deliveries/${made.deliveryId}`,
  'AgentPaymentsController.list': '/api/agent/payments',
  'AgentPaymentsController.detail': `/api/agent/payments/${made.paymentId}`,
  'AgentReviewsController.list': '/api/agent/reviews?state=closed',
});

describe('what an Agent key reads', () => {
  it('has a request here for every agent route that reads', () => {
    const routes = discoverRoutes(moduleRef)
      .filter((r) => isAgentRoute(r) && r.method === 'get')
      .map((r) => r.name);

    expect(Object.keys(reads()).sort()).toEqual(routes.sort());
  });

  it('carries no User’s id, Role or name', async () => {
    for (const [name, path] of Object.entries(reads())) {
      const res = await asAgent('get', path).expect(200);

      expectNoUser(res.body, name);
    }
  });
});

describe('what an Agent key’s writes answer', () => {
  it('carries no User’s id, Role or name, the key’s creator included', async () => {
    const plan = { name: 'Team', amount: '300000' };
    const table = { name: 'Page', planIds: [made.planId], ...look };
    const writes: [string, object][] = [
      ['/api/agent/pricing-plans', plan],
      [`/api/agent/pricing-plans/${made.planId}`, plan],
      ['/api/agent/pricing-tables', table],
      [`/api/agent/pricing-tables/${made.tableId}`, table],
      [`/api/agent/pricing-plans/${made.planId}/archive`, {}],
      ['/api/agent/publishable-keys', { label: 'A', allowedOrigins: [SHOP] }],
      [`/api/agent/publishable-keys/${made.publishableKeyId}/revoke`, {}],
      [
        '/api/agent/webhook-endpoints',
        { url: `${SHOP}/other`, eventKinds: ['payment.created'] },
      ],
    ];
    for (const [path, body] of writes) {
      const res = await asAgent('post', path, body);

      expect([200, 201], `${path} ${JSON.stringify(res.body)}`).toContain(
        res.status,
      );
      expectNoUser(res.body, path);
    }
  });
});

describe('the Console', () => {
  it('still names who made and changed things', async () => {
    const get = (path: string) =>
      admin.get(path).set('X-Mode', 'test').expect(200);

    const plan = await get(`/internal/pricing-plans/${made.planId}`);
    expect(plan.body.updatedBy).toMatchObject({
      userId: platform.user.id,
      label: 'Super Admin (PayBridge)',
    });
    const table = await get(`/internal/pricing-tables/${made.tableId}`);
    expect(table.body.updatedBy.userId).toBe(platform.user.id);
    const keys = await get('/internal/publishable-keys');
    expect(keys.body.items[0].createdBy.label).toBe('Super Admin (PayBridge)');
    const endpoints = await get('/internal/webhook-endpoints');
    expect(endpoints.body.items[0].updatedBy.role).toBe('SUPER_ADMIN');
    const delivery = await get(
      `/internal/webhook-deliveries/${made.deliveryId}`,
    );
    expect(delivery.body.history[0].triggeredBy.label).toBe(
      'Super Admin (PayBridge)',
    );
  });
});

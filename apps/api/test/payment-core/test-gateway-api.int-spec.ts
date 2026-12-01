import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { RecordingEmailSender } from '../../src/identity/infrastructure/email/recording-email-sender.js';
import { EmailSender } from '../../src/identity/domain/services/email-sender.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { ProvisionTestGateway } from '../../src/payment-core/application/use-cases/provision-test-gateway.js';
import { OutboxRelay } from '../../src/payment-core/infrastructure/queue/outbox-relay.js';
import { ManageWebhookEndpoints } from '../../src/webhooks/application/use-cases/webhook-endpoints.js';
import { PAYMENT_EVENT_KINDS } from '../../src/webhooks/domain/entities/event-kinds.js';
import { WEBHOOK_DELIVERY_OPTIONS } from '../../src/webhooks/infrastructure/config/delivery-options.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { createPublishableKey, SHOP_ORIGIN } from '../setup/checkout.js';
import {
  DEFAULT_ORGANIZATION_ID,
  ensureOtherOrganization,
  OTHER_ORGANIZATION_ID,
  testScope,
} from '../setup/organizations.js';
import { connectFakeGateway, resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';

// Ticket 07: an Organization's automated tests settle a Test Gateway attempt
// through the API with a Test API Key, without a browser. The outcome has
// exactly the effects of the simulator page (ticket 06).

const prisma = createTestPrismaClient();
const emails = new RecordingEmailSender();
let moduleRef: TestingModule;
let app: INestApplication;

let receiver: Server;
let receiverUrl: string;
let received: { type: string; paymentId: string }[] = [];

beforeAll(async () => {
  receiver = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      received.push({ type: body.type, paymentId: body.data?.paymentId });
      res.end('ok');
    });
  });
  await new Promise<void>((r) => receiver.listen(0, '127.0.0.1', r));
  receiverUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;

  moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EmailSender)
    .useValue(emails)
    .overrideProvider(WEBHOOK_DELIVERY_OPTIONS)
    .useValue({ protection: false, timeoutMs: 10_000, responseBodyLimit: 1024 })
    .compile();
  app = moduleRef.createNestApplication({ logger: false, rawBody: true });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  receiver.closeAllConnections();
  await new Promise((r) => receiver.close(r));
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase(prisma);
  received = [];
  await moduleRef
    .get(ProvisionTestGateway)
    .forOrganization(DEFAULT_ORGANIZATION_ID);
});

const http = () => request(app.getHttpServer());

let testKey: string;
beforeEach(async () => {
  testKey = await createApiKey(prisma, DEFAULT_ORGANIZATION_ID, 'CI', 'TEST');
});

/** A Test Payment with an attempt started at `gatewayId`. */
async function startAttempt(gatewayId = 'test', amount = '150000') {
  const payment = await http()
    .post('/api/payments')
    .set(bearer(testKey))
    .send({ amount, currency: 'VND', upstreamReference: `order-${newId()}` })
    .expect(201);
  const attempt = await http()
    .post(`/api/payments/${payment.body.id}/attempts`)
    .set(bearer(testKey))
    .send({ gatewayId, returnUrl: 'https://shop.example/return' })
    .expect(201);
  return {
    paymentId: payment.body.id as string,
    attemptKey: attempt.body.attempt.id as string,
  };
}

/** Sets an attempt's outcome through the API, as a customer's CI would. */
const settleThroughApi = (
  attemptKey: string,
  body: object,
  key: string = testKey,
) =>
  http()
    .post(`/api/test-attempts/${attemptKey}/outcome`)
    .set(bearer(key))
    .send(body);

/** Sets an attempt's outcome on the simulator page (ticket 06). */
const settleOnPage = (attemptKey: string, body: object) =>
  http().post(`/api/test-gateway/attempts/${attemptKey}/outcome`).send(body);

type Channel = 'page' | 'api';

interface Observed {
  readonly paymentStatus: string;
  readonly attemptStatus: string;
  readonly reviewReason: string | null;
  readonly webhooks: readonly string[];
}

/**
 * Runs one outcome through a channel and reports what the Organization sees:
 * the Payment status, the attempt and its Review, and the Webhooks sent.
 */
async function settleAndObserve(
  channel: Channel,
  outcome: string,
  extra: object = {},
): Promise<Observed> {
  const { paymentId, attemptKey } = await startAttempt();
  if (outcome === 'PAID_LATE') {
    await http()
      .post(`/api/payments/${paymentId}/cancel`)
      .set(bearer(testKey))
      .expect(200);
  }
  const body = { outcome, ...extra };
  const res =
    channel === 'api'
      ? await settleThroughApi(attemptKey, body)
      : await settleOnPage(attemptKey, body);
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ attemptKey, outcome });

  // The Callback has been processed once its inbox row is.
  await expect
    .poll(
      async () =>
        (
          await prisma.webhookInbox.findFirst({
            where: { gatewayId: 'test', attemptKey },
          })
        )?.status,
      { timeout: 10_000 },
    )
    .toBe('PROCESSED');
  // Every Payment Event is published and delivered to the endpoint.
  await moduleRef.get(OutboxRelay).publishPending();
  const events = await prisma.outboxEvent.count({ where: { paymentId } });
  await expect
    .poll(
      async () => [
        await prisma.webhookDelivery.count({
          where: { paymentId, status: 'SUCCEEDED' },
        }),
        received.filter((w) => w.paymentId === paymentId).length,
      ],
      { timeout: 10_000 },
    )
    .toEqual([events, events]);

  const read = await http()
    .get(`/api/payments/${paymentId}`)
    .set(bearer(testKey))
    .expect(200);
  const attempt = read.body.attempts.find(
    (a: { id: string }) => a.id === attemptKey,
  );
  const row = await prisma.paymentTransaction.findUniqueOrThrow({
    where: { id: attemptKey },
  });
  return {
    paymentStatus: read.body.status,
    attemptStatus: attempt.status,
    reviewReason: row.reviewReason,
    webhooks: received
      .filter((w) => w.paymentId === paymentId)
      .map((w) => w.type)
      .sort(),
  };
}

describe('settling a Test Gateway attempt through the API', () => {
  beforeEach(async () => {
    await moduleRef
      .get(ManageWebhookEndpoints)
      .create(
        testScope,
        { url: `${receiverUrl}/hook`, eventKinds: [...PAYMENT_EVENT_KINDS] },
        { userId: randomUUID(), role: 'ORGANIZATION_ADMIN', name: 'Admin' },
      );
  });

  it.each([
    {
      outcome: 'PAID',
      expected: {
        paymentStatus: 'SUCCEEDED',
        attemptStatus: 'SUCCEEDED',
        reviewReason: null,
        webhooks: ['payment.created', 'payment.succeeded'],
      },
    },
    {
      outcome: 'DECLINED',
      expected: {
        paymentStatus: 'PENDING',
        attemptStatus: 'FAILED',
        reviewReason: null,
        webhooks: ['payment.created'],
      },
    },
    {
      outcome: 'PENDING',
      expected: {
        paymentStatus: 'PENDING',
        attemptStatus: 'PENDING',
        reviewReason: null,
        webhooks: ['payment.created'],
      },
    },
    {
      outcome: 'PAID_DIFFERENT_AMOUNT',
      extra: { amount: '100000' },
      expected: {
        attemptStatus: 'REQUIRES_REVIEW',
        reviewReason: 'AMOUNT_MISMATCH',
      },
    },
    {
      outcome: 'PAID_LATE',
      expected: {
        paymentStatus: 'CANCELLED',
        attemptStatus: 'REQUIRES_REVIEW',
        reviewReason: 'LATE_SUCCESS_ON_CLOSED_PAYMENT',
      },
    },
  ])(
    '$outcome has the same Payment status, Review and Webhooks as on the page',
    async ({ outcome, extra, expected }) => {
      const onPage = await settleAndObserve('page', outcome, extra);
      const throughApi = await settleAndObserve('api', outcome, extra);

      expect(onPage).toMatchObject(expected);
      expect(throughApi).toEqual(onPage);
    },
  );

  it('refuses "paid late" on an open attempt, like the page', async () => {
    const { attemptKey } = await startAttempt();

    const res = await settleThroughApi(attemptKey, { outcome: 'PAID_LATE' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('TEST_OUTCOME_NOT_ALLOWED');
  });

  it('validates the body', async () => {
    const { attemptKey } = await startAttempt();

    await settleThroughApi(attemptKey, { outcome: 'MAYBE' }).expect(400);
    await settleThroughApi('not-a-uuid', { outcome: 'PAID' }).expect(400);
  });
});

describe('who may settle through the API', () => {
  it('refuses a Live API Key', async () => {
    const { attemptKey } = await startAttempt();
    const liveKey = await createApiKey(prisma, DEFAULT_ORGANIZATION_ID);

    const res = await settleThroughApi(
      attemptKey,
      { outcome: 'PAID' },
      liveKey,
    );

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('TEST_API_KEY_REQUIRED');
    expect(
      (
        await prisma.paymentTransaction.findUniqueOrThrow({
          where: { id: attemptKey },
        })
      ).status,
    ).toBe('PENDING');
  });

  it('refuses a Publishable Key, even a Test one', async () => {
    const { attemptKey } = await startAttempt();
    const { key } = await createPublishableKey(
      prisma,
      DEFAULT_ORGANIZATION_ID,
      [SHOP_ORIGIN],
      'TEST',
    );

    const res = await http()
      .post(`/api/test-attempts/${attemptKey}/outcome`)
      .set(bearer(key))
      .set('origin', SHOP_ORIGIN)
      .send({ outcome: 'PAID' });

    expect(res.status).toBe(401);
  });

  it('refuses a request without a key', async () => {
    const { attemptKey } = await startAttempt();

    await http()
      .post(`/api/test-attempts/${attemptKey}/outcome`)
      .send({ outcome: 'PAID' })
      .expect(401);
  });

  it('finds no attempt at another PaymentGateway', async () => {
    await connectFakeGateway(prisma, 'TEST');
    const { attemptKey } = await startAttempt('fake');

    const res = await settleThroughApi(attemptKey, { outcome: 'PAID' });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('TEST_ATTEMPT_NOT_FOUND');
  });

  it('finds no attempt of another Organization', async () => {
    const { attemptKey } = await startAttempt();
    await ensureOtherOrganization(prisma);
    const otherKey = await createApiKey(
      prisma,
      OTHER_ORGANIZATION_ID,
      'Other CI',
      'TEST',
    );

    const res = await settleThroughApi(
      attemptKey,
      { outcome: 'PAID' },
      otherKey,
    );

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('TEST_ATTEMPT_NOT_FOUND');
  });
});

describe('the public API docs', () => {
  it('document the endpoint, its outcomes and its refusals', () => {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );

    const operation = doc.paths['/api/test-attempts/{attemptKey}/outcome']
      ?.post as
      { summary?: string; responses: Record<string, unknown> } | undefined;
    expect(operation?.summary).toMatch(/Test API Key/);
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '404', '409']),
    );
    expect(JSON.stringify(doc.components?.schemas)).toContain(
      'PAID_DIFFERENT_AMOUNT',
    );
  });
});

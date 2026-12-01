import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { RecordingEmailSender } from '../../src/identity/infrastructure/email/recording-email-sender.js';
import { EmailSender } from '../../src/identity/domain/services/email-sender.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { ManageGatewayConnections } from '../../src/payment-core/application/use-cases/manage-gateway-connections.js';
import { ProvisionTestGateway } from '../../src/payment-core/application/use-cases/provision-test-gateway.js';
import { OutboxRelay } from '../../src/payment-core/infrastructure/queue/outbox-relay.js';
import { ManageWebhookEndpoints } from '../../src/webhooks/application/use-cases/webhook-endpoints.js';
import { WEBHOOK_DELIVERY_OPTIONS } from '../../src/webhooks/infrastructure/config/delivery-options.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { DEFAULT_ORGANIZATION_ID, testScope } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp } from '../setup/users.js';

// Ticket 06: PayBridge's own Test Gateway (ADR 0012). A Payment made in Test
// Mode goes through the Test Gateway to its simulator page; the outcome the
// tester chooses reaches Core as a signed Callback through the normal intake
// and ends as a Webhook, exactly as in Live.

const prisma = createTestPrismaClient();
const emails = new RecordingEmailSender();
let moduleRef: TestingModule;
let app: INestApplication;

let receiver: Server;
let receiverUrl: string;
let received: { path: string; body: string }[] = [];

beforeAll(async () => {
  receiver = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      received.push({
        path: req.url ?? '',
        body: Buffer.concat(chunks).toString('utf8'),
      });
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
});

const http = () => request(app.getHttpServer());

/** The default Organization's Test Gateway Connection, as a new Organization gets it. */
async function connectTestGateway() {
  await moduleRef
    .get(ProvisionTestGateway)
    .forOrganization(DEFAULT_ORGANIZATION_ID);
  return prisma.gatewayConnection.findFirstOrThrow({
    where: { organizationId: DEFAULT_ORGANIZATION_ID, gatewayId: 'test' },
  });
}

/** A Test Payment with an attempt started at the Test Gateway. */
async function startTestAttempt(amount = '150000') {
  const key = await createApiKey(
    prisma,
    DEFAULT_ORGANIZATION_ID,
    'Test key',
    'TEST',
  );
  const payment = await http()
    .post('/api/payments')
    .set(bearer(key))
    .send({ amount, currency: 'VND', upstreamReference: `order-${newId()}` })
    .expect(201);
  const attempt = await http()
    .post(`/api/payments/${payment.body.id}/attempts`)
    .set(bearer(key))
    .send({ gatewayId: 'test', returnUrl: 'https://shop.example/return' })
    .expect(201);
  return {
    key,
    paymentId: payment.body.id as string,
    attemptKey: attempt.body.attempt.id as string,
    nextAction: attempt.body.attempt.nextAction as {
      type: string;
      url: string;
    },
  };
}

const payment = async (key: string, id: string) =>
  (await http().get(`/api/payments/${id}`).set(bearer(key)).expect(200)).body;

const choose = (attemptKey: string, body: object) =>
  http().post(`/api/test-gateway/attempts/${attemptKey}/outcome`).send(body);

async function attemptStatus(attemptKey: string) {
  return (
    await prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: attemptKey },
    })
  ).status;
}

describe('the Test Gateway Connection', () => {
  it('is connected, enabled, for every new Organization, in Test Mode only, with a generated secret', async () => {
    const sa = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });

    const res = await sa
      .post('/internal/organizations')
      .send({ name: 'Fresh Co', adminEmail: `admin-${newId()}@paybridge.test` })
      .expect(201);

    const connections = await prisma.gatewayConnection.findMany({
      where: { organizationId: res.body.id },
    });
    expect(connections).toEqual([
      expect.objectContaining({
        gatewayId: 'test',
        mode: 'TEST',
        enabled: true,
        credentialsCiphertext: expect.any(String),
      }),
    ]);
  });

  it('gets its secret when the API starts, for connections the migration created', async () => {
    await prisma.$executeRaw`
      INSERT INTO core_gateway_connections (id, organization_id, mode, gateway_id, updated_at)
      VALUES (gen_random_uuid(), ${DEFAULT_ORGANIZATION_ID}::uuid, 'TEST', 'test', now())`;

    await moduleRef.get(ProvisionTestGateway).sealMissingSecrets();

    const connection = await prisma.gatewayConnection.findFirstOrThrow({
      where: { gatewayId: 'test' },
    });
    expect(connection.credentialsCiphertext).toEqual(expect.any(String));
    // Once sealed, it can take payments.
    const { nextAction } = await startTestAttempt();
    expect(nextAction.type).toBe('REDIRECT');
  });

  it('takes no credentials from anyone and never runs in Live', async () => {
    const connections = moduleRef.get(ManageGatewayConnections);

    await expect(
      connections.create(testScope, {
        gatewayId: 'test',
        credentials: { secret: 'mine' },
      }),
    ).rejects.toThrow(/takes no credentials/);
    await expect(
      connections.create({ ...testScope, mode: 'LIVE' }, { gatewayId: 'test' }),
    ).rejects.toThrow(/Live Mode/);
  });

  it('can be disabled like any Gateway Connection', async () => {
    const connection = await connectTestGateway();
    await moduleRef
      .get(ManageGatewayConnections)
      .setEnabled(testScope, connection.id, false);
    const key = await createApiKey(
      prisma,
      DEFAULT_ORGANIZATION_ID,
      'k',
      'TEST',
    );
    const created = await http()
      .post('/api/payments')
      .set(bearer(key))
      .send({
        amount: '1000',
        currency: 'VND',
        upstreamReference: `o-${newId()}`,
      })
      .expect(201);

    const res = await http()
      .post(`/api/payments/${created.body.id}/attempts`)
      .set(bearer(key))
      .send({ gatewayId: 'test', returnUrl: 'https://shop.example/return' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('GATEWAY_DISABLED');
  });
});

describe('paying through the simulator page', () => {
  beforeEach(async () => {
    await connectTestGateway();
  });

  it('sends the Customer to the simulator page, which shows the Amount', async () => {
    const { attemptKey, nextAction } = await startTestAttempt('150000');

    expect(nextAction).toEqual({
      type: 'REDIRECT',
      url: `http://localhost:3200/test-gateway/${attemptKey}`,
    });
    const shown = await http()
      .get(`/api/test-gateway/attempts/${attemptKey}`)
      .expect(200);
    expect(shown.body).toEqual({
      attemptKey,
      amount: '150000',
      currency: 'VND',
      status: 'PENDING',
      open: true,
      returnUrl: 'https://shop.example/return',
    });
  });

  it('"paid" arrives as a signed Callback and ends as a Test Webhook', async () => {
    const { endpoint, secret } = await moduleRef
      .get(ManageWebhookEndpoints)
      .create(
        testScope,
        { url: `${receiverUrl}/hook`, eventKinds: ['payment.succeeded'] },
        { userId: randomUUID(), role: 'ORGANIZATION_ADMIN', name: 'Admin' },
      );
    const { key, paymentId, attemptKey } = await startTestAttempt();

    await choose(attemptKey, { outcome: 'PAID' }).expect(200);

    await expect
      .poll(async () => (await payment(key, paymentId)).status, {
        timeout: 10_000,
      })
      .toBe('SUCCEEDED');
    // The Callback went through the normal intake: it is in the inbox.
    expect(
      await prisma.webhookInbox.count({
        where: { gatewayId: 'test', attemptKey },
      }),
    ).toBe(1);
    await moduleRef.get(OutboxRelay).publishPending();
    await expect.poll(() => received.length, { timeout: 10_000 }).toBe(1);
    const [webhook] = received;
    const body = JSON.parse(webhook!.body);
    expect(body).toMatchObject({
      type: 'payment.succeeded',
      mode: 'test',
      data: { paymentId, gatewayId: 'test' },
    });
    expect(endpoint.id).toBeDefined();
    expect(secret).toMatch(/^whsec_/);
  });

  it('"declined" fails the attempt and leaves the Payment open', async () => {
    const { key, paymentId, attemptKey } = await startTestAttempt();

    await choose(attemptKey, { outcome: 'DECLINED' }).expect(200);

    await expect
      .poll(() => attemptStatus(attemptKey), { timeout: 10_000 })
      .toBe('FAILED');
    expect((await payment(key, paymentId)).status).toBe('PENDING');
  });

  it('"left pending" changes nothing, and a re-query answers pending', async () => {
    const { key, paymentId, attemptKey } = await startTestAttempt();

    await choose(attemptKey, { outcome: 'PENDING' }).expect(200);
    await http()
      .get(`/api/payments/${paymentId}/return`)
      .query({ attemptId: attemptKey });

    expect(await attemptStatus(attemptKey)).toBe('PENDING');
    expect((await payment(key, paymentId)).status).toBe('PENDING');
  });

  it('"paid a different Amount" opens an amount-mismatch Review', async () => {
    const { attemptKey } = await startTestAttempt('150000');

    await choose(attemptKey, {
      outcome: 'PAID_DIFFERENT_AMOUNT',
      amount: '100000',
    }).expect(200);

    await expect
      .poll(
        () =>
          prisma.paymentTransaction.findUniqueOrThrow({
            where: { id: attemptKey },
          }),
        { timeout: 10_000 },
      )
      .toMatchObject({
        status: 'REQUIRES_REVIEW',
        reviewReason: 'AMOUNT_MISMATCH',
      });
  });

  it('"paid late" after the attempt closed produces a Late Success', async () => {
    const { key, paymentId, attemptKey } = await startTestAttempt();
    await http()
      .post(`/api/payments/${paymentId}/cancel`)
      .set(bearer(key))
      .expect(200);
    await expect.poll(() => attemptStatus(attemptKey)).toBe('CANCELLED');

    const res = await choose(attemptKey, { outcome: 'PAID_LATE' });

    expect(res.status).toBe(200);
    await expect
      .poll(
        () =>
          prisma.paymentTransaction.findUniqueOrThrow({
            where: { id: attemptKey },
          }),
        { timeout: 10_000 },
      )
      .toMatchObject({
        status: 'REQUIRES_REVIEW',
        reviewReason: 'LATE_SUCCESS_ON_CLOSED_PAYMENT',
      });
  });

  it('accepts "paid late" only once the attempt is closed, and the others only while it is open', async () => {
    const { key, paymentId, attemptKey } = await startTestAttempt();

    const early = await choose(attemptKey, { outcome: 'PAID_LATE' });
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('TEST_OUTCOME_NOT_ALLOWED');

    await http()
      .post(`/api/payments/${paymentId}/cancel`)
      .set(bearer(key))
      .expect(200);
    const late = await choose(attemptKey, { outcome: 'PAID' });
    expect(late.status).toBe(409);
  });

  it('a re-query answers from the recorded outcome', async () => {
    const { key, paymentId, attemptKey } = await startTestAttempt();
    // The outcome is recorded, but its Callback is lost on the way.
    await prisma.testGatewayAttempt.update({
      where: { attemptKey },
      data: { status: 'SUCCEEDED', paidAmount: '150000' },
    });

    await http()
      .get(`/api/payments/${paymentId}/return`)
      .query({ attemptId: attemptKey });

    await expect
      .poll(async () => (await payment(key, paymentId)).status, {
        timeout: 10_000,
      })
      .toBe('SUCCEEDED');
  });

  it('knows no attempt of another gateway or of Live', async () => {
    await http().get(`/api/test-gateway/attempts/${randomUUID()}`).expect(404);
    await choose(randomUUID(), { outcome: 'PAID' }).expect(404);
    await choose('not-a-uuid', { outcome: 'PAID' }).expect(400);
  });

  it('refuses a Callback signed with another connection secret', async () => {
    const connection = await prisma.gatewayConnection.findFirstOrThrow({
      where: { gatewayId: 'test' },
    });
    const { attemptKey } = await startTestAttempt();
    const body = JSON.stringify({
      attemptKey,
      status: 'SUCCEEDED',
      amount: '150000',
      eventId: randomUUID(),
    });

    await http()
      .post(`/api/webhooks/test/${connection.id}`)
      .set('content-type', 'application/json')
      .set(
        'x-test-gateway-signature',
        createHmac('sha256', 'guessed').update(body).digest('hex'),
      )
      .send(body)
      .expect(400);
    expect(await prisma.webhookInbox.count()).toBe(0);
  });
});

import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import Stripe from 'stripe';
import { AppModule } from '../../src/app.module.js';
import { STRIPE_HTTP_CLIENT } from '../../src/gateways/gateways.module.js';
import { FixtureHttpClient } from '../../src/gateways/stripe/fixture-http-client.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { ManageGatewayConnections } from '../../src/payment-core/application/use-cases/manage-gateway-connections.js';
import { ProcessWebhook } from '../../src/payment-core/application/workers/process-webhook.js';
import {
  GatewayConnectionExistsError,
  InvalidGatewayCredentialsError,
} from '../../src/payment-core/domain/errors.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import {
  DEFAULT_ORGANIZATION_ID,
  defaultScope,
  testScope,
} from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';

// Test Mode ticket 05 (ADR 0012): an Organization connects a PaymentGateway
// once per Mode, the plugin runs in that Mode, and Callbacks take their
// Gateway Connection's Mode.

const LIVE = {
  secretKey: 'sk_live_per_mode',
  webhookSecret: 'whsec_live_per_mode',
  publishableKey: 'pk_live_per_mode',
};
const TEST = {
  secretKey: 'sk_test_per_mode',
  webhookSecret: 'whsec_test_per_mode',
  publishableKey: 'pk_test_per_mode',
};

const prisma = createTestPrismaClient();
const stripeHttp = new FixtureHttpClient();
const signer = new Stripe('sk_test_signer');
let app: INestApplication;
let moduleRef: TestingModule;
let connections: ManageGatewayConnections;
let liveKey: string;
let testKey: string;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(STRIPE_HTTP_CLIENT)
    .useValue(stripeHttp)
    .compile();
  app = moduleRef.createNestApplication({ logger: false, rawBody: true });
  applyGlobalPrefix(app);
  await app.init();
  connections = moduleRef.get(ManageGatewayConnections);
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase(prisma);
  liveKey = await createApiKey(prisma, DEFAULT_ORGANIZATION_ID, 'Live', 'LIVE');
  testKey = await createApiKey(prisma, DEFAULT_ORGANIZATION_ID, 'Test', 'TEST');
});

const api = () => request(app.getHttpServer());

async function startStripeAttempt(key: string) {
  const created = await api()
    .post('/api/payments')
    .set(bearer(key))
    .send({
      amount: '150000',
      currency: 'VND',
      upstreamReference: `order-${newId()}`,
    })
    .expect(201);
  // Each Stripe account has its own PaymentIntents.
  stripeHttp.respond(200, 'payment-intent.requires-payment-method', {
    id: `pi_${randomUUID().replaceAll('-', '')}`,
  });
  const res = await api()
    .post(`/api/payments/${created.body.id}/attempts`)
    .set(bearer(key))
    .send({ gatewayId: 'stripe', returnUrl: 'https://shop.example/return' });
  return { paymentId: created.body.id as string, res };
}

/** A signed `payment_intent.succeeded` for the attempt, sent to a Callback URL. */
function sendSucceeded(
  path: string,
  attemptKey: string,
  options: { secret: string; livemode: boolean },
) {
  const body = JSON.stringify({
    id: `evt_${randomUUID().replaceAll('-', '')}`,
    object: 'event',
    type: 'payment_intent.succeeded',
    livemode: options.livemode,
    data: {
      object: {
        id: 'pi_per_mode',
        object: 'payment_intent',
        amount: 150000,
        amount_received: 150000,
        livemode: options.livemode,
        metadata: { attemptKey },
      },
    },
  });
  return api()
    .post(path)
    .set('content-type', 'application/json')
    .set(
      'stripe-signature',
      signer.webhooks.generateTestHeaderString({
        payload: body,
        secret: options.secret,
      }),
    )
    .send(body);
}

/** Processes the stored Callback (whether or not the queue got there first). */
async function processed(inboxId: string) {
  await moduleRef.get(ProcessWebhook).execute(inboxId);
  for (let i = 0; i < 50; i += 1) {
    const row = await prisma.webhookInbox.findUniqueOrThrow({
      where: { id: inboxId },
    });
    if (row.status === 'PROCESSED' || row.status === 'FAILED') return row;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Callback ${inboxId} was never processed`);
}

const paymentStatus = (id: string) =>
  prisma.payment.findUniqueOrThrow({ where: { id } }).then((p) => p.status);

describe('connecting a PaymentGateway per Mode', () => {
  it('connects Stripe once in each Mode, each Mode seeing only its own', async () => {
    const live = await connections.create(defaultScope, {
      gatewayId: 'stripe',
      credentials: LIVE,
    });
    const test = await connections.create(testScope, {
      gatewayId: 'stripe',
      credentials: TEST,
    });

    expect(live.mode).toBe('LIVE');
    expect(test.mode).toBe('TEST');
    const stripeIn = async (scope: typeof defaultScope) =>
      (await connections.list(scope))
        .filter((c) => c.gatewayId === 'stripe')
        .map((c) => c.id);
    expect(await stripeIn(defaultScope)).toEqual([live.id]);
    expect(await stripeIn(testScope)).toEqual([test.id]);

    await expect(
      connections.create(testScope, { gatewayId: 'stripe', credentials: TEST }),
    ).rejects.toBeInstanceOf(GatewayConnectionExistsError);
  });

  it('refuses Stripe test keys on a Live connection and live keys on a Test one', async () => {
    await expect(
      connections.create(defaultScope, {
        gatewayId: 'stripe',
        credentials: TEST,
      }),
    ).rejects.toBeInstanceOf(InvalidGatewayCredentialsError);
    await expect(
      connections.create(testScope, { gatewayId: 'stripe', credentials: LIVE }),
    ).rejects.toBeInstanceOf(InvalidGatewayCredentialsError);
    await expect(
      connections.create(testScope, {
        gatewayId: 'stripe',
        credentials: { ...TEST, secretKey: 'rk_live_per_mode' },
      }),
    ).rejects.toBeInstanceOf(InvalidGatewayCredentialsError);

    const test = await connections.create(testScope, {
      gatewayId: 'stripe',
      credentials: TEST,
    });
    await expect(
      connections.replaceCredentials(testScope, test.id, LIVE),
    ).rejects.toBeInstanceOf(InvalidGatewayCredentialsError);
    expect(
      await prisma.gatewayConnection.count({ where: { gatewayId: 'stripe' } }),
    ).toBe(1);
  });
});

describe('a PaymentTransaction uses only its Payment’s Mode', () => {
  it('a Test Payment never uses the Live connection', async () => {
    await connections.create(defaultScope, {
      gatewayId: 'stripe',
      credentials: LIVE,
    });

    const refused = await startStripeAttempt(testKey);
    expect(refused.res.status).toBe(409);
    expect(refused.res.body.code).toBe('GATEWAY_NOT_CONNECTED');

    await connections.create(testScope, {
      gatewayId: 'stripe',
      credentials: TEST,
    });
    const test = await startStripeAttempt(testKey);
    const live = await startStripeAttempt(liveKey);
    expect(test.res.status, JSON.stringify(test.res.body)).toBe(201);
    expect(live.res.status, JSON.stringify(live.res.body)).toBe(201);
    expect(test.res.body.attempt.nextAction.clientParams.publishableKey).toBe(
      TEST.publishableKey,
    );
    expect(live.res.body.attempt.nextAction.clientParams.publishableKey).toBe(
      LIVE.publishableKey,
    );
  });
});

describe('a Callback takes its Gateway Connection’s Mode', () => {
  it('a Callback to a Test connection updates only Test data', async () => {
    const liveConnection = await connections.create(defaultScope, {
      gatewayId: 'stripe',
      credentials: LIVE,
    });
    const testConnection = await connections.create(testScope, {
      gatewayId: 'stripe',
      credentials: TEST,
    });
    const test = await startStripeAttempt(testKey);
    const live = await startStripeAttempt(liveKey);
    const testAttempt = test.res.body.attempt.id as string;

    // Signed with the Test webhook secret, sent to the Test connection's URL.
    await sendSucceeded(
      `/api/webhooks/stripe/${testConnection.id}`,
      testAttempt,
      {
        secret: TEST.webhookSecret,
        livemode: false,
      },
    ).expect(200);

    const [stored] = await prisma.webhookInbox.findMany();
    expect(stored).toMatchObject({
      organizationId: DEFAULT_ORGANIZATION_ID,
      mode: 'TEST',
    });
    expect((await processed(stored!.id)).status).toBe('PROCESSED');
    expect(await paymentStatus(test.paymentId)).toBe('SUCCEEDED');
    expect(await paymentStatus(live.paymentId)).toBe('PENDING');

    // The Live connection cannot reach the Test attempt: its Callback is
    // stored in Live, where no such attempt exists.
    const second = await startStripeAttempt(testKey);
    const secondAttempt = second.res.body.attempt.id as string;
    await sendSucceeded(
      `/api/webhooks/stripe/${liveConnection.id}`,
      secondAttempt,
      {
        secret: LIVE.webhookSecret,
        livemode: true,
      },
    ).expect(200);
    const liveRow = await prisma.webhookInbox.findFirstOrThrow({
      where: { attemptKey: secondAttempt },
    });
    expect(liveRow.mode).toBe('LIVE');
    expect((await processed(liveRow.id)).status).toBe('FAILED');
    expect(await paymentStatus(second.paymentId)).toBe('PENDING');
  });
});

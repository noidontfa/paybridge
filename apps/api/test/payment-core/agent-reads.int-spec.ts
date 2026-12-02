import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { AGENT_OPERATION_REFUSED } from '../../src/identity/infrastructure/http/agent-endpoint.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import {
  organizationScope,
  type OrganizationScope,
} from '../../src/payment-core/domain/value-objects/organization-scope.js';
import { PrismaTransactionRunner } from '../../src/payment-core/infrastructure/prisma/transaction-runner.js';
import { bearer } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 08: an Agent key reads Test Mode Payments and Reviews of
// its own Organization, and changes none of them (ADR 0013). Over HTTP on real
// PostgreSQL.

const PAYMENTS = '/api/agent/payments';
const REVIEWS = '/api/agent/reviews';

/** What a PaymentGateway handed back, which no agent read may repeat. */
const SECRETS = [
  'pi_secret_client',
  'pk_test_gateway_credential',
  'provider-ref-123',
  'sk_test_echoed_by_gateway',
  'raw-metadata-value',
];

const prisma = createTestPrismaClient();
const repos = new PrismaTransactionRunner(prisma).repositories;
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

let organizationId: string;
let admin: SignedInHttp;
let key: string;
let own: Seeded;
let live: Seeded;
let foreign: Seeded;

beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  organizationId = await createOrganization(prisma);
  const stranger = await createOrganization(prisma, 'Stranger');
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  key = created.body.key as string;
  own = await paymentInReview(
    organizationScope(organizationId, 'TEST'),
    'own-test',
  );
  live = await paymentInReview(
    organizationScope(organizationId, 'LIVE'),
    'own-live',
  );
  foreign = await paymentInReview(
    organizationScope(stranger, 'TEST'),
    'foreign-test',
  );
});

interface Seeded {
  readonly paymentId: string;
  readonly attemptId: string;
}

/** A Payment whose one attempt is a Review, as a Callback of a wrong Amount leaves it. */
async function paymentInReview(
  scope: OrganizationScope,
  upstreamReference: string,
): Promise<Seeded> {
  const openedAt = new Date('2026-11-20T10:00:00.000Z');
  const payment = await repos.payments.create(scope, {
    id: newId(),
    merchantOrderId: upstreamReference,
    amount: '150000',
    currency: 'VND',
    status: 'PENDING',
    expiresAt: new Date('2030-01-01T00:00:00.000Z'),
  });
  const attempt = await repos.payments.createAttempt(scope, {
    id: newId(),
    paymentId: payment.id,
    gatewayId: 'fake',
    status: 'CREATED',
  });
  await repos.payments.updateAttempt(scope, attempt.id, {
    status: 'REQUIRES_REVIEW',
    providerRef: `provider-ref-123-${upstreamReference}`,
    nextAction: {
      type: 'CLIENT_SDK',
      token: 'pi_secret_client',
      clientParams: { publishableKey: 'pk_test_gateway_credential' },
    },
    providerMetadata: {
      providerReportedAmount: '140000',
      other: 'raw-metadata-value',
    },
    reviewReason: 'AMOUNT_MISMATCH',
    reviewOpenedAt: openedAt,
    refundRequired: true,
  });
  await repos.statusTransitions.record(scope, {
    entityType: 'PAYMENT_TRANSACTION',
    entityId: attempt.id,
    fromStatus: 'PENDING',
    toStatus: 'REQUIRES_REVIEW',
    trigger: 'webhook',
    actor: 'system',
    reason: 'gateway said sk_test_echoed_by_gateway',
  });
  await repos.outbox.add(scope, {
    eventType: 'PaymentRequiresReview',
    paymentId: payment.id,
    payload: { paymentId: payment.id, reviewReason: 'AMOUNT_MISMATCH' },
  });
  return { paymentId: payment.id, attemptId: attempt.id };
}

const asAgent = (path: string) =>
  request(app.getHttpServer()).get(path).set(bearer(key));

function expectNoSecrets(body: unknown): void {
  const text = JSON.stringify(body);
  for (const secret of SECRETS) expect(text).not.toContain(secret);
}

const ids = (body: { items: { id: string }[] }) => body.items.map((i) => i.id);

describe('reading Payments with an Agent key', () => {
  it('lists only the key’s own Organization’s Test Payments', async () => {
    const res = await asAgent(`${PAYMENTS}?mode=live`)
      .set('X-Mode', 'live')
      .set('X-Organization-Id', 'all')
      .expect(200);

    expect(ids(res.body)).toEqual([own.paymentId]);
    expect(res.body.nextCursor).toBeNull();
    expect(res.body.items[0]).toMatchObject({
      upstreamReference: 'own-test',
      amount: '150000',
      status: 'PENDING',
      latestTransaction: { gatewayId: 'fake', status: 'REQUIRES_REVIEW' },
    });
  });

  it('filters the list as the Console does', async () => {
    const none = await asAgent(`${PAYMENTS}?status=SUCCEEDED`).expect(200);
    expect(none.body.items).toEqual([]);
    const invalid = await asAgent(`${PAYMENTS}?status=NOPE`).expect(400);
    expect(invalid.body.statusCode).toBe(400);
  });

  it('shows a Payment with its attempts, status history and Payment Events', async () => {
    const res = await asAgent(`${PAYMENTS}/${own.paymentId}`).expect(200);

    expect(res.body).toMatchObject({
      id: own.paymentId,
      upstreamReference: 'own-test',
      status: 'PENDING',
      attempts: [
        {
          id: own.attemptId,
          gatewayId: 'fake',
          status: 'REQUIRES_REVIEW',
          reviewReason: 'AMOUNT_MISMATCH',
          refundRequired: true,
          providerReportedAmount: '140000',
          transitions: [
            {
              fromStatus: 'PENDING',
              toStatus: 'REQUIRES_REVIEW',
              trigger: 'webhook',
            },
          ],
        },
      ],
      events: [{ type: 'PaymentRequiresReview', paymentId: own.paymentId }],
    });
  });

  it('never repeats what a PaymentGateway handed back', async () => {
    const detail = await asAgent(`${PAYMENTS}/${own.paymentId}`).expect(200);
    const list = await asAgent(PAYMENTS).expect(200);

    expectNoSecrets(detail.body);
    expectNoSecrets(list.body);
  });

  it('does not find a Live Payment or another Organization’s', async () => {
    for (const id of [live.paymentId, foreign.paymentId, 'not-a-payment']) {
      const res = await asAgent(`${PAYMENTS}/${id}`)
        .set('X-Mode', 'live')
        .expect(404);
      expect(res.body.message).toBe(`Payment "${id}" not found`);
    }
  });
});

describe('reading Reviews with an Agent key', () => {
  it('lists only the key’s own Organization’s Test Reviews, with the Payment and why', async () => {
    const res = await asAgent(`${REVIEWS}?mode=live`)
      .set('X-Mode', 'live')
      .set('X-Organization-Id', 'all')
      .expect(200);

    expect(ids(res.body)).toEqual([own.attemptId]);
    expect(res.body.items[0]).toMatchObject({
      reason: 'AMOUNT_MISMATCH',
      state: 'open',
      refundRequired: true,
      providerReportedAmount: '140000',
      payment: { id: own.paymentId, upstreamReference: 'own-test' },
    });
    expectNoSecrets(res.body);
  });

  it('filters the list as the Console does', async () => {
    const closed = await asAgent(`${REVIEWS}?state=closed`).expect(200);
    expect(closed.body.items).toEqual([]);
    await asAgent(`${REVIEWS}?reason=NOPE`).expect(400);
  });
});

describe('what an Agent key cannot do to a Review or a Refund', () => {
  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(path).set(bearer(key)).send(body);

  const stored = async () => ({
    attempt: await prisma.paymentTransaction.findUniqueOrThrow({
      where: { id: own.attemptId },
    }),
    refunds: await prisma.refund.count(),
  });

  const expectRefused = async (path: string, body: object) => {
    const res = await post(path, body).expect(403);
    expect(res.body).toMatchObject({
      code: 'FORBIDDEN',
      message: AGENT_OPERATION_REFUSED,
    });
  };

  it('resolve a Review: refused in plain words, and the Review stays open', async () => {
    const before = await stored();
    const resolution = { attemptId: own.attemptId, note: 'Looks paid' };

    await expectRefused(
      `${PAYMENTS}/${own.paymentId}/review-resolution`,
      resolution,
    );
    await expectRefused(`${REVIEWS}/${own.attemptId}/resolve`, resolution);
    // The operator route does not know the key at all.
    await post(
      `/internal/payments/${own.paymentId}/review-resolution`,
      resolution,
    ).expect(401);

    expect(await stored()).toEqual(before);
  });

  it('create a Refund: refused in plain words, and none is made', async () => {
    await expectRefused('/api/agent/refunds', { amount: '1000' });
    await expectRefused(`${PAYMENTS}/${own.paymentId}/refunds`, {
      amount: '1000',
    });

    expect((await stored()).refunds).toBe(0);
  });
});

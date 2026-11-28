import { newId } from '../../src/payment-core/domain/ids.js';
import { PrismaTransactionRunner } from '../../src/payment-core/infrastructure/prisma/transaction-runner.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { defaultScope, testScope } from '../setup/organizations.js';
import { ScopeMismatchError } from '../../src/payment-core/domain/value-objects/organization-scope.js';

// ADR 0011: Test and Live are two Modes inside one Organization. A scope names
// one Mode, and nothing in one Mode is visible from the other.

const prisma = createTestPrismaClient();
const runner = new PrismaTransactionRunner(prisma);
const repos = runner.repositories;

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

const livePayment = defaultScope;

function newPayment(merchantOrderId: string) {
  return {
    id: newId(),
    merchantOrderId,
    amount: '50000',
    currency: 'VND',
    status: 'PENDING' as const,
    expiresAt: new Date('2030-01-01T00:00:00.000Z'),
  };
}

describe('Mode isolation in Payment Core', () => {
  it('lets the same Upstream Reference exist once in each Mode', async () => {
    const live = await repos.payments.create(
      livePayment,
      newPayment('order-1'),
    );
    const test = await repos.payments.create(testScope, newPayment('order-1'));

    expect(live.mode).toBe('LIVE');
    expect(test.mode).toBe('TEST');
    expect(
      await repos.payments.findIdByUpstreamReference(testScope, 'order-1'),
    ).toBe(test.id);
    expect(
      await repos.payments.findIdByUpstreamReference(livePayment, 'order-1'),
    ).toBe(live.id);
  });

  it('never shows a Live Payment to a Test scope, nor the reverse', async () => {
    const live = await repos.payments.create(
      livePayment,
      newPayment('order-live'),
    );
    const test = await repos.payments.create(
      testScope,
      newPayment('order-test'),
    );

    expect(await repos.payments.findById(testScope, live.id)).toBeNull();
    expect(await repos.payments.findById(livePayment, test.id)).toBeNull();
    expect((await repos.payments.findById(testScope, test.id))?.id).toBe(
      test.id,
    );
  });

  it('refuses an attempt in another Mode than its Payment', async () => {
    const live = await repos.payments.create(
      livePayment,
      newPayment('order-live'),
    );

    await expect(
      repos.payments.createAttempt(testScope, {
        id: newId(),
        paymentId: live.id,
        gatewayId: 'fake',
        status: 'CREATED',
      }),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
    expect(
      (await repos.payments.findById(livePayment, live.id))?.attempts,
    ).toEqual([]);
  });

  it('refuses a Payment Event, raw response or idempotency record in another Mode than its parent', async () => {
    const live = await repos.payments.create(
      livePayment,
      newPayment('order-live'),
    );
    const attempt = await repos.payments.createAttempt(livePayment, {
      id: newId(),
      paymentId: live.id,
      gatewayId: 'fake',
      status: 'CREATED',
    });

    await expect(
      repos.outbox.add(testScope, {
        eventType: 'PaymentCreated',
        paymentId: live.id,
        payload: {},
      }),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
    await expect(
      repos.gatewayRawResponses.record(testScope, {
        attemptId: attempt.id,
        operation: 'initiate',
        payload: {},
      }),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
    await expect(
      repos.idempotencyKeys.create(testScope, {
        key: 'k1',
        requestHash: 'h',
        responseStatus: 201,
        responseBody: {},
        paymentId: live.id,
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
      }),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
  });

  it('keeps idempotency keys apart per Mode', async () => {
    const record = (paymentId: string) => ({
      key: 'same-key',
      requestHash: 'h',
      responseStatus: 201,
      responseBody: { paymentId },
      paymentId,
      expiresAt: new Date('2030-01-01T00:00:00.000Z'),
    });
    const live = await repos.payments.create(livePayment, newPayment('o-1'));
    const test = await repos.payments.create(testScope, newPayment('o-1'));

    await repos.idempotencyKeys.create(livePayment, record(live.id));
    await repos.idempotencyKeys.create(testScope, record(test.id));

    expect(
      (await repos.idempotencyKeys.find(testScope, 'same-key'))?.paymentId,
    ).toBe(test.id);
    expect(
      (await repos.idempotencyKeys.find(livePayment, 'same-key'))?.paymentId,
    ).toBe(live.id);
  });
});

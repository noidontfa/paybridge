import { Test, type TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module.js';
import { PrismaModule } from '../../src/database/prisma.module.js';
import { GatewaysModule } from '../../src/gateways/gateways.module.js';
import { FakeGatewayPlugin } from '../../src/gateways/fake/fake-gateway.plugin.js';
import { GatewayManager } from '../../src/payment-core/application/gateway-manager.js';
import { succeedPayment } from '../../src/payment-core/application/apply-provider-outcome.js';
import { PaymentService } from '../../src/payment-core/application/payment.service.js';
import { ExpirePayment } from '../../src/payment-core/application/workers/expire-payment.js';
import type { PaymentTransaction } from '../../src/payment-core/domain/entities/payment-transaction.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { GatewayManagerModule } from '../../src/payment-core/gateway-manager.module.js';
import type { Repositories } from '../../src/payment-core/domain/repositories/repositories.js';
import { TransactionRunner } from '../../src/payment-core/domain/repositories/transaction-runner.js';
import { PaymentCoreModule } from '../../src/payment-core/payment-core.module.js';
import { GatewayUnavailableError } from '../../src/payment-core/port/index.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import {
  DEFAULT_ORGANIZATION_ID,
  defaultScope,
  testScope,
} from '../setup/organizations.js';
import { subscribeToRealtime } from '../setup/realtime.js';

// Realtime ticket 02: Core publishes *Payment changed* on the Redis channel
// once the transaction that recorded a transition has committed.

const prisma = createTestPrismaClient();
const CAUSE = { trigger: 'test', actor: 'system' };
let moduleRef: TestingModule;
let payments: PaymentService;
let fake: FakeGatewayPlugin;
let runner: TransactionRunner;
let expiry: ExpirePayment;
let realtime: Awaited<ReturnType<typeof subscribeToRealtime>>;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [
      AppConfigModule,
      PrismaModule,
      GatewayManagerModule.forRoot({ imports: [GatewaysModule] }),
      PaymentCoreModule,
    ],
  }).compile();
  await moduleRef.init();
  payments = moduleRef.get(PaymentService);
  fake = moduleRef
    .get(GatewayManager, { strict: false })
    .resolve('fake') as FakeGatewayPlugin;
  runner = moduleRef.get(TransactionRunner);
  expiry = moduleRef.get(ExpirePayment);
  realtime = await subscribeToRealtime();
});

afterAll(async () => {
  realtime.close();
  await moduleRef.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  fake.reset();
  await resetDatabase(prisma);
  realtime.clear();
});

/** *Payment changed* as one commit publishes it: once to each of its rooms. */
function paymentChanged(paymentId: string, mode: 'LIVE' | 'TEST') {
  return [
    {
      type: 'update',
      room: `organization:${DEFAULT_ORGANIZATION_ID}:${mode}`,
      kind: 'payment.changed',
      id: paymentId,
      permission: 'payments:view',
    },
    {
      type: 'update',
      room: `payment:${paymentId}`,
      kind: 'payment.changed',
      id: paymentId,
    },
  ];
}

async function createPayment(scope = testScope) {
  const { payment } = await payments.createPayment(scope, {
    amount: '150000',
    currency: 'VND',
    upstreamReference: `order-${newId()}`,
  });
  return payment;
}

function startAttempt(paymentId: string) {
  return payments.startAttempt(defaultScope, {
    paymentId,
    gatewayId: 'fake',
    returnUrl: 'https://shop.example/return',
  });
}

/** A Live Payment whose creation has already been heard and forgotten. */
async function pendingPayment() {
  const payment = await createPayment(defaultScope);
  await realtime.about(payment.id, 2);
  realtime.clear();
  return payment;
}

describe('Payment changed', () => {
  it('is published for a new Payment to its Organization+Mode room and its Payment room', async () => {
    const payment = await createPayment();

    expect(await realtime.about(payment.id, 2)).toEqual(
      paymentChanged(payment.id, 'TEST'),
    );
  });

  it('is published for a new attempt', async () => {
    const payment = await pendingPayment();
    // The gateway is down, so the new attempt is the only change.
    fake.scriptInitiate(new GatewayUnavailableError('provider down'));

    await startAttempt(payment.id);

    expect(await realtime.about(payment.id, 2)).toEqual(
      paymentChanged(payment.id, 'LIVE'),
    );
  });

  it('is published for an attempt transition, once per commit', async () => {
    const payment = await pendingPayment();

    // Two commits: the new attempt, then its move to PENDING.
    await startAttempt(payment.id);

    expect(await realtime.about(payment.id, 4)).toEqual([
      ...paymentChanged(payment.id, 'LIVE'),
      ...paymentChanged(payment.id, 'LIVE'),
    ]);
  });

  it('is published when the merchant cancels the Payment', async () => {
    const payment = await pendingPayment();

    await payments.cancelPayment(defaultScope, payment.id);

    expect(await realtime.about(payment.id, 2)).toEqual(
      paymentChanged(payment.id, 'LIVE'),
    );
  });

  it('is published when the Payment expires', async () => {
    const payment = await pendingPayment();
    await prisma.payment.update({
      where: { id: payment.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    await expect(expiry.execute(payment.id)).resolves.toBe('expired');

    expect(await realtime.about(payment.id, 2)).toEqual(
      paymentChanged(payment.id, 'LIVE'),
    );
  });

  it('is published when the Payment succeeds', async () => {
    const payment = await pendingPayment();
    fake.scriptInitiate(new GatewayUnavailableError('provider down'));
    const { attempt } = await startAttempt(payment.id);
    await realtime.about(payment.id, 2);
    realtime.clear();

    // The attempt and its Payment in one commit: published once.
    await runner.run(async (repos) => {
      const locked = await repos.payments.findForUpdate(
        defaultScope,
        payment.id,
      );
      await succeedPayment(repos, locked!, attempt, CAUSE);
    });

    expect(await realtime.about(payment.id, 2)).toEqual(
      paymentChanged(payment.id, 'LIVE'),
    );
  });
});

describe('only what has committed', () => {
  /** Succeeds the Payment inside the transaction bound to `repos`. */
  async function succeed(repos: Repositories, paymentId: string) {
    const locked = await repos.payments.findForUpdate(defaultScope, paymentId);
    await succeedPayment(
      repos,
      locked!,
      { id: newId(), gatewayId: 'fake' } as PaymentTransaction,
      CAUSE,
    );
  }

  it('publishes nothing when the transaction rolls back', async () => {
    const payment = await pendingPayment();

    await expect(
      runner.run(async (repos) => {
        await succeed(repos, payment.id);
        throw new Error('rolled back on purpose');
      }),
    ).rejects.toThrow('rolled back on purpose');

    // The API publishes on one connection, in order: once a later change is
    // heard, anything from the rolled-back one would have been too.
    const later = await createPayment();
    await realtime.about(later.id, 2);
    expect(realtime.soFar(payment.id)).toEqual([]);
  });

  it('publishes nothing while the transaction is open', async () => {
    const payment = await pendingPayment();
    let heardWhileOpen: unknown;

    await runner.run(async (repos) => {
      await succeed(repos, payment.id);
      // Another commit, heard while this transaction is still open.
      const other = await createPayment();
      await realtime.about(other.id, 2);
      heardWhileOpen = realtime.soFar(payment.id);
    });

    expect(heardWhileOpen).toEqual([]);
    expect(await realtime.about(payment.id, 2)).toEqual(
      paymentChanged(payment.id, 'LIVE'),
    );
  });

  it('publishes nothing for a replayed create, which changes nothing', async () => {
    const input = {
      amount: '150000',
      currency: 'VND',
      upstreamReference: `order-${newId()}`,
    };
    const options = { idempotencyKey: newId() };
    const { payment } = await payments.createPayment(
      defaultScope,
      input,
      options,
    );
    await realtime.about(payment.id, 2);
    realtime.clear();

    await payments.createPayment(defaultScope, input, options);

    const later = await createPayment();
    await realtime.about(later.id, 2);
    expect(realtime.soFar(payment.id)).toEqual([]);
  });
});

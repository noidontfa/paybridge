import { Test, type TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module.js';
import { PrismaModule } from '../../src/database/prisma.module.js';
import { GatewaysModule } from '../../src/gateways/gateways.module.js';
import { FakeGatewayPlugin } from '../../src/gateways/fake/fake-gateway.plugin.js';
import { GatewayManager } from '../../src/payment-core/application/gateway-manager.js';
import { PaymentService } from '../../src/payment-core/application/payment.service.js';
import { recordAttemptTransition } from '../../src/payment-core/application/record-attempt-transition.js';
import { RequeryAttempt } from '../../src/payment-core/application/workers/requery-attempt.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import type { ReviewReason } from '../../src/payment-core/domain/statuses.js';
import { GatewayManagerModule } from '../../src/payment-core/gateway-manager.module.js';
import { TransactionRunner } from '../../src/payment-core/domain/repositories/transaction-runner.js';
import { PaymentCoreModule } from '../../src/payment-core/payment-core.module.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import {
  DEFAULT_ORGANIZATION_ID,
  defaultScope,
} from '../setup/organizations.js';
import { subscribeToRealtime } from '../setup/realtime.js';

// Realtime ticket 06: Core publishes *Review opened/closed* once the
// transaction that opened or closed a Review has committed.

const prisma = createTestPrismaClient();
const CAUSE = { trigger: 'test', actor: 'system' };
const HOUR = 60 * 60 * 1000;
let moduleRef: TestingModule;
let payments: PaymentService;
let fake: FakeGatewayPlugin;
let runner: TransactionRunner;
let requery: RequeryAttempt;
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
  requery = moduleRef.get(RequeryAttempt);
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

/** *Review opened/closed* as one commit publishes it: to the Organization+Mode room only. */
const reviewChanged = (attemptId: string) => [
  {
    type: 'update',
    room: `organization:${DEFAULT_ORGANIZATION_ID}:LIVE`,
    kind: 'review.changed',
    id: attemptId,
    permission: 'payments:view',
  },
];

/** A Live Payment with one attempt, in `status`, whose creation is forgotten. */
async function seed(
  status: 'PENDING' | 'REQUIRES_REVIEW',
  reviewReason: ReviewReason = 'AMBIGUOUS_PROVIDER_STATUS',
  openedHoursAgo = 73,
) {
  const { payment } = await payments.createPayment(defaultScope, {
    amount: '150000',
    currency: 'VND',
    upstreamReference: `order-${newId()}`,
  });
  const attemptId = newId();
  await runner.run(async (tx) => {
    await tx.payments.createAttempt(defaultScope, {
      id: attemptId,
      paymentId: payment.id,
      gatewayId: 'fake',
      status,
    });
    if (status === 'REQUIRES_REVIEW') {
      await tx.payments.updateAttempt(defaultScope, attemptId, {
        reviewReason,
        reviewOpenedAt: new Date(Date.now() - openedHoursAgo * HOUR),
        refundRequired: true,
      });
    }
  });
  // Seeding publishes nothing about a Review: it bypasses the transitions.
  await new Promise((r) => setTimeout(r, 100));
  realtime.clear();
  return { paymentId: payment.id, attemptId };
}

const reviews = (id: string) =>
  realtime.soFar(id).filter((m) => m.kind === 'review.changed');

describe('Review opened/closed', () => {
  it('is published when a Review opens, with the attempt id, to the Organization+Mode room', async () => {
    const { paymentId, attemptId } = await seed('PENDING');

    await runner.run(async (repos) => {
      const locked = await repos.payments.findForUpdate(
        defaultScope,
        paymentId,
      );
      const attempt = locked!.attempts.find((a) => a.id === attemptId)!;
      await recordAttemptTransition(repos, attempt, 'REQUIRES_REVIEW', CAUSE);
    });

    expect(await realtime.about(attemptId, 1)).toEqual(
      reviewChanged(attemptId),
    );
  });

  it('is published when the automatic re-query closes a Review', async () => {
    const { attemptId } = await seed(
      'REQUIRES_REVIEW',
      'AMBIGUOUS_PROVIDER_STATUS',
      1,
    );
    fake.scriptQuery({
      status: 'SUCCEEDED',
      amount: '150000',
      rawPayload: { fake: 'query' },
    });

    await expect(requery.executeReview(attemptId)).resolves.toBe('applied');

    expect(await realtime.about(attemptId, 1)).toEqual(
      reviewChanged(attemptId),
    );
  });

  it('is published when an operator resolves a Review', async () => {
    const { paymentId, attemptId } = await seed('REQUIRES_REVIEW');

    await payments.resolveReview(defaultScope, {
      paymentId,
      attemptId,
      actor: newId(),
      actorRole: 'OPERATOR',
      actorName: 'Operator',
      note: 'Checked with the provider',
      status: 'FAILED',
    });

    expect(await realtime.about(attemptId, 1)).toEqual(
      reviewChanged(attemptId),
    );
  });

  it('is not published for a note, which neither opens nor closes the Review', async () => {
    const { paymentId, attemptId } = await seed(
      'REQUIRES_REVIEW',
      'DUPLICATE_SUCCESS',
    );

    await payments.resolveReview(defaultScope, {
      paymentId,
      attemptId,
      actor: newId(),
      actorRole: 'OPERATOR',
      actorName: 'Operator',
      note: 'Waiting for the provider',
    });

    // The API publishes on one connection, in order: a later change heard
    // means anything from the note would have been too.
    const later = await seed('PENDING');
    await runner.run(async (repos) => {
      const locked = await repos.payments.findForUpdate(
        defaultScope,
        later.paymentId,
      );
      const attempt = locked!.attempts.find((a) => a.id === later.attemptId)!;
      await recordAttemptTransition(repos, attempt, 'REQUIRES_REVIEW', CAUSE);
    });
    await realtime.about(later.attemptId, 1);
    expect(reviews(attemptId)).toEqual([]);
  });

  it('is not published when the transaction rolls back', async () => {
    const { paymentId, attemptId } = await seed('PENDING');

    await expect(
      runner.run(async (repos) => {
        const locked = await repos.payments.findForUpdate(
          defaultScope,
          paymentId,
        );
        const attempt = locked!.attempts.find((a) => a.id === attemptId)!;
        await recordAttemptTransition(repos, attempt, 'REQUIRES_REVIEW', CAUSE);
        throw new Error('rolled back on purpose');
      }),
    ).rejects.toThrow('rolled back on purpose');

    const later = await seed('PENDING');
    await runner.run(async (repos) => {
      const locked = await repos.payments.findForUpdate(
        defaultScope,
        later.paymentId,
      );
      const attempt = locked!.attempts.find((a) => a.id === later.attemptId)!;
      await recordAttemptTransition(repos, attempt, 'REQUIRES_REVIEW', CAUSE);
    });
    await realtime.about(later.attemptId, 1);
    expect(realtime.soFar(attemptId)).toEqual([]);
  });

  it('is not published when an attempt moves between other statuses', async () => {
    const { paymentId, attemptId } = await seed('PENDING');

    await runner.run(async (repos) => {
      const locked = await repos.payments.findForUpdate(
        defaultScope,
        paymentId,
      );
      const attempt = locked!.attempts.find((a) => a.id === attemptId)!;
      await recordAttemptTransition(repos, attempt, 'FAILED', CAUSE);
    });

    // Still *Payment changed*, never a Review.
    await realtime.about(paymentId, 2);
    expect(reviews(attemptId)).toEqual([]);
    expect(realtime.soFar(paymentId)).not.toEqual([]);
  });
});

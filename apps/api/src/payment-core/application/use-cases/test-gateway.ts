import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid } from 'uuid';
import {
  TestApiKeyRequiredError,
  TestAttemptNotFoundError,
  TestOutcomeNotAllowedError,
} from '../../domain/errors.js';
import type { Payment } from '../../domain/entities/payment.js';
import type { PaymentTransaction } from '../../domain/entities/payment-transaction.js';
import { isOpenAttempt } from '../../domain/rules/attempt-transitions.js';
import type { AttemptStatus } from '../../domain/statuses.js';
import type { GatewayConnection } from '../../domain/entities/gateway-connection.js';
import {
  ALL_ORGANIZATIONS,
  scopeOfRow,
  type OrganizationScope,
} from '../../domain/value-objects/organization-scope.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import {
  isSettleableGateway,
  type NormalizedStatus,
  type SettleableGateway,
  type TestGatewayMetadata,
} from '../../port/index.js';
import { ConnectionPlugins } from '../connection-plugins.js';
import { WebhookIntake } from '../webhook-intake.js';

/** The outcomes a tester can choose on the simulator page (or, ticket 07, the API). */
export const TEST_OUTCOMES = [
  'PAID',
  'DECLINED',
  'PENDING',
  'PAID_DIFFERENT_AMOUNT',
  'PAID_LATE',
] as const;

export type TestOutcome = (typeof TEST_OUTCOMES)[number];

/** An attempt at the Test Gateway, as the simulator page shows it. */
export interface TestGatewayAttemptView {
  readonly attemptKey: string;
  readonly amount: string;
  readonly currency: string;
  readonly status: AttemptStatus;
  /** Whether the attempt can still end normally; "paid late" is for a closed one. */
  readonly open: boolean;
  /** Where the page sends the Customer once an outcome is chosen. */
  readonly returnUrl: string | null;
}

export interface SettleTestAttemptInput {
  readonly attemptKey: string;
  readonly outcome: TestOutcome;
  /** For PAID_DIFFERENT_AMOUNT: the Amount paid; default the Payment's Amount minus 1. */
  readonly amount?: string;
}

export interface SettledTestAttempt {
  readonly attemptKey: string;
  readonly outcome: TestOutcome;
  /** What the Callback reported. */
  readonly status: NormalizedStatus;
  readonly amount: string | null;
}

/** A Test Mode attempt at a gateway whose outcome PayBridge decides. */
interface SettleableAttempt {
  readonly payment: Payment;
  readonly attempt: PaymentTransaction;
  readonly connection: GatewayConnection;
  readonly plugin: SettleableGateway;
}

/**
 * Finds a Test Mode attempt at the Test Gateway by its Attempt Key, across
 * Organizations (anyone holding the simulator link may settle it, ADR 0012)
 * or inside one scope (ticket 07: a Test API Key). Core does not name the
 * gateway: an attempt whose Gateway Connection's plugin is settleable is one
 * at the Test Gateway.
 */
async function findSettleableAttempt(
  runner: TransactionRunner,
  plugins: ConnectionPlugins,
  attemptKey: string,
  scope?: OrganizationScope,
): Promise<SettleableAttempt> {
  const repos = runner.repositories;
  const key = attemptKey.toLowerCase();
  const readScope = scope ?? ALL_ORGANIZATIONS;
  const paymentId = isUuid(key)
    ? await repos.payments.findPaymentIdByAttemptId(readScope, key)
    : null;
  const payment = paymentId
    ? await repos.payments.findById(readScope, paymentId)
    : null;
  const attempt = payment?.attempts.find((a) => a.id === key);
  if (!payment || !attempt || attempt.mode !== 'TEST') {
    throw new TestAttemptNotFoundError(attemptKey);
  }
  const connection = await repos.gatewayConnections.findByGateway(
    scopeOfRow(attempt),
    attempt.gatewayId,
  );
  const plugin = connection ? plugins.forConnection(connection) : null;
  if (!connection || !plugin || !isSettleableGateway(plugin)) {
    throw new TestAttemptNotFoundError(attemptKey);
  }
  return { payment, attempt, connection, plugin };
}

/** What the simulator page shows for an attempt. */
@Injectable()
export class ShowTestGatewayAttempt {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(ConnectionPlugins) private readonly plugins: ConnectionPlugins,
  ) {}

  async execute(
    attemptKey: string,
    scope?: OrganizationScope,
  ): Promise<TestGatewayAttemptView> {
    const { payment, attempt } = await findSettleableAttempt(
      this.runner,
      this.plugins,
      attemptKey,
      scope,
    );
    const metadata = (attempt.providerMetadata ?? {}) as TestGatewayMetadata;
    return {
      attemptKey: attempt.id,
      amount: payment.amount,
      currency: payment.currency,
      status: attempt.status,
      open: isOpenAttempt(attempt.status),
      returnUrl:
        typeof metadata.returnUrl === 'string' ? metadata.returnUrl : null,
    };
  }
}

/**
 * Settles a Test Gateway attempt with the outcome a tester chose: the Test
 * Gateway records it (so re-queries answer from it) and signs the Callback it
 * would send, and Core receives that Callback through the normal intake for
 * the attempt's Gateway Connection, as if it had arrived at
 * `POST /api/webhooks/test/<connectionId>`. Reviews, Late Success and
 * Webhooks then follow exactly as in Live.
 *
 * "Paid late" is accepted only for a closed attempt (it is how a tester
 * produces a Late Success); every other outcome only for an open one.
 *
 * The simulator page passes no scope (its link is the credential); the API
 * (ticket 07) passes its API Key's scope, which must be a Test one and finds
 * only that Organization's attempts.
 */
@Injectable()
export class SettleTestGatewayAttempt {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(ConnectionPlugins) private readonly plugins: ConnectionPlugins,
    @Inject(WebhookIntake) private readonly intake: WebhookIntake,
  ) {}

  async execute(
    input: SettleTestAttemptInput,
    scope?: OrganizationScope,
  ): Promise<SettledTestAttempt> {
    if (scope && scope.mode !== 'TEST') throw new TestApiKeyRequiredError();
    const { payment, attempt, connection, plugin } =
      await findSettleableAttempt(
        this.runner,
        this.plugins,
        input.attemptKey,
        scope,
      );
    const open = isOpenAttempt(attempt.status);
    if ((input.outcome === 'PAID_LATE') === open) {
      throw new TestOutcomeNotAllowedError(
        input.attemptKey,
        input.outcome,
        attempt.status,
      );
    }
    const reported = reportedOutcome(input, payment.amount);

    const callback = await plugin.settle({
      attemptKey: attempt.id,
      ...reported,
    });
    const ack = await this.intake.receive(
      { connectionId: connection.id },
      { gatewayId: attempt.gatewayId, ...callback },
    );
    if (ack.httpStatus < 200 || ack.httpStatus >= 300) {
      throw new Error(
        `The Test Gateway Callback for ${attempt.id} was refused (${ack.httpStatus})`,
      );
    }
    return { attemptKey: attempt.id, outcome: input.outcome, ...reported };
  }
}

function reportedOutcome(
  input: SettleTestAttemptInput,
  amount: string,
): { status: NormalizedStatus; amount: string | null } {
  switch (input.outcome) {
    case 'PAID':
    case 'PAID_LATE':
      return { status: 'SUCCEEDED', amount };
    case 'DECLINED':
      return { status: 'FAILED', amount: null };
    case 'PENDING':
      return { status: 'PENDING', amount };
    case 'PAID_DIFFERENT_AMOUNT':
      return { status: 'SUCCEEDED', amount: input.amount ?? otherThan(amount) };
  }
}

/** An Amount that differs from `amount` (one dong less, or more for 1). */
function otherThan(amount: string): string {
  const whole = BigInt(amount.split('.')[0]!);
  return String(whole > 1n ? whole - 1n : whole + 1n);
}

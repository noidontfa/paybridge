import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { OrganizationProvisioner } from '../../../identity/port/index.js';
import { validate as isUuid } from 'uuid';
import {
  GatewayConnectionExistsError,
  TestApiKeyRequiredError,
  TestAttemptNotFoundError,
  TestOutcomeNotAllowedError,
} from '../../domain/errors.js';
import type { Payment } from '../../domain/entities/payment.js';
import type { PaymentTransaction } from '../../domain/entities/payment-transaction.js';
import { isOpenAttempt } from '../../domain/rules/attempt-transitions.js';
import type { AttemptStatus } from '../../domain/statuses.js';
import {
  ALL_ORGANIZATIONS,
  organizationScope,
  scopeOfRow,
  type OrganizationScope,
} from '../../domain/value-objects/organization-scope.js';
import { CredentialCipher } from '../../domain/services/credential-cipher.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import {
  isSimulatedGateway,
  TEST_GATEWAY_ID,
  type NormalizedStatus,
  type TestGatewayMetadata,
} from '../../port/index.js';
import { ConnectionPlugins } from '../connection-plugins.js';
import { GatewayManager } from '../gateway-manager.js';
import { WebhookIntake } from '../webhook-intake.js';
import { ManageGatewayConnections } from './manage-gateway-connections.js';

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

/**
 * Finds a Test Mode attempt at the Test Gateway by its Attempt Key, across
 * Organizations (anyone holding the simulator link may settle it, ADR 0012)
 * or inside one scope (ticket 07: a Test API Key).
 */
async function findTestAttempt(
  runner: TransactionRunner,
  attemptKey: string,
  scope?: OrganizationScope,
): Promise<{ payment: Payment; attempt: PaymentTransaction }> {
  const repo = runner.repositories.payments;
  const key = attemptKey.toLowerCase();
  const readScope = scope ?? ALL_ORGANIZATIONS;
  const paymentId = isUuid(key)
    ? await repo.findPaymentIdByAttemptId(readScope, key)
    : null;
  const payment = paymentId ? await repo.findById(readScope, paymentId) : null;
  const attempt = payment?.attempts.find((a) => a.id === key);
  if (
    !payment ||
    !attempt ||
    attempt.gatewayId !== TEST_GATEWAY_ID ||
    attempt.mode !== 'TEST'
  ) {
    throw new TestAttemptNotFoundError(attemptKey);
  }
  return { payment, attempt };
}

/** What the simulator page shows for an attempt. */
@Injectable()
export class ShowTestGatewayAttempt {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
  ) {}

  async execute(
    attemptKey: string,
    scope?: OrganizationScope,
  ): Promise<TestGatewayAttemptView> {
    const { payment, attempt } = await findTestAttempt(
      this.runner,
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
    const { payment, attempt } = await findTestAttempt(
      this.runner,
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

    const connection =
      await this.runner.repositories.gatewayConnections.findByGateway(
        scopeOfRow(attempt),
        TEST_GATEWAY_ID,
      );
    if (!connection) throw new TestAttemptNotFoundError(input.attemptKey);
    const plugin = this.plugins.forConnection(connection);
    if (!isSimulatedGateway(plugin)) {
      throw new Error(`Gateway "${TEST_GATEWAY_ID}" cannot be settled`);
    }

    const callback = await plugin.settle({
      attemptKey: attempt.id,
      ...reported,
    });
    const ack = await this.intake.receive(
      { connectionId: connection.id },
      { gatewayId: TEST_GATEWAY_ID, ...callback },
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

/**
 * Gives every Organization its Test Gateway Connection (ADR 0012): enabled,
 * in Test Mode, with a secret PayBridge generates. A new Organization gets it
 * when created; the migration inserts one for every Organization that existed
 * before, and `sealMissingSecrets` (run when the API starts) generates the
 * secrets SQL could not.
 */
@Injectable()
export class ProvisionTestGateway
  extends OrganizationProvisioner
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(ProvisionTestGateway.name);

  constructor(
    @Inject(ManageGatewayConnections)
    private readonly connections: ManageGatewayConnections,
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(GatewayManager) private readonly gateways: GatewayManager,
    @Inject(CredentialCipher) private readonly cipher: CredentialCipher,
  ) {
    super();
  }

  /** A new Organization (Identity calls this once it is created). */
  provision(organizationId: string): Promise<void> {
    return this.forOrganization(organizationId);
  }

  /** Connections the migration created get their secrets before any request. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.sealMissingSecrets();
    } catch (error) {
      this.logger.error(
        `Could not generate Test Gateway secrets: ${String(error)}`,
      );
    }
  }

  /** Connects the Organization's Test Gateway; does nothing if it is connected. */
  async forOrganization(organizationId: string): Promise<void> {
    try {
      await this.connections.create(organizationScope(organizationId, 'TEST'), {
        gatewayId: TEST_GATEWAY_ID,
      });
    } catch (error) {
      if (!(error instanceof GatewayConnectionExistsError)) throw error;
    }
  }

  /** Seals a generated secret into every Test Gateway Connection without one. */
  async sealMissingSecrets(): Promise<number> {
    const repo = this.runner.repositories.gatewayConnections;
    let sealed = 0;
    for (const row of await repo.list(ALL_ORGANIZATIONS)) {
      if (row.gatewayId !== TEST_GATEWAY_ID || row.credentialsCiphertext) {
        continue;
      }
      const credentials = this.gateways.generateCredentials(TEST_GATEWAY_ID);
      await repo.replaceCredentials(
        scopeOfRow(row),
        row.id,
        this.cipher.encrypt(JSON.stringify(credentials)),
      );
      sealed += 1;
    }
    if (sealed > 0) {
      this.logger.log(
        `Generated secrets for ${sealed} Test Gateway Connections`,
      );
    }
    return sealed;
  }
}

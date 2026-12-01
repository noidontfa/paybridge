import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  GatewayNotFoundError,
  GatewayRejectedError,
  GatewayUnavailableError,
  InvalidCallbackError,
  NORMALIZED_STATUSES,
  OutcomeUnknownError,
  TEST_GATEWAY_ID,
  type CallbackInput,
  type CallbackResult,
  type CancelInput,
  type CancelResult,
  type GatewayCapabilities,
  type GatewayPluginFactory,
  type InitiateInput,
  type InitiateResult,
  type NormalizedStatus,
  type QueryInput,
  type QueryResult,
  type SettleableGateway,
  type Settlement,
  type TestGatewayEntry,
  type TestGatewayLedger,
  type TestGatewayMetadata,
} from '../../payment-core/port/index.js';
import { signBody, verifyBody } from '../shared/hmac-signature.js';

const SIGNATURE_HEADER = 'x-test-gateway-signature';
const SUCCESS_ACK = { httpStatus: 200, body: { ok: true } } as const;
const ERROR_ACK = { httpStatus: 400, body: { ok: false } } as const;

/** What a Test Gateway Connection stores: the secret PayBridge generated for it. */
export interface TestGatewayCredentials {
  readonly secret: string;
}

export interface TestGatewayOptions {
  /** Signs and verifies this Gateway Connection's Callbacks. */
  readonly secret: string;
  readonly ledger: TestGatewayLedger;
  /**
   * The checkout app's public URL; the simulator page is
   * `<simulatorUrl>/test-gateway/<attemptKey>`. Undefined when the
   * deployment has no checkout app: `initiate` is then refused.
   */
  readonly simulatorUrl: string | undefined;
}

/** The JSON body of a Test Gateway Callback. */
interface TestGatewayCallbackBody {
  readonly attemptKey: string;
  readonly status: NormalizedStatus;
  readonly amount: string | null;
  readonly eventId: string;
}

const callbackBodySchema = z.object({
  attemptKey: z.string().min(1),
  status: z.enum(NORMALIZED_STATUSES),
  amount: z.string().nullable(),
  eventId: z.string().min(1),
});

/**
 * PayBridge's own Test Gateway (ADR 0012), Test Mode only. It moves no
 * money: `initiate` sends the Customer to the simulator page in the checkout
 * app, where a tester chooses the outcome; `settle` records it in the ledger
 * and returns the signed Callback PayBridge then receives through the normal
 * intake. `query` and Refunds answer from the ledger.
 */
export class TestGatewayPlugin implements SettleableGateway {
  readonly gatewayId = TEST_GATEWAY_ID;
  readonly mode = 'test' as const;
  readonly capabilities: GatewayCapabilities = {
    supportsCancel: true,
    supportsSettle: true,
  };
  readonly callbackHeaders = ['content-type', SIGNATURE_HEADER] as const;

  private readonly secret: string;
  private readonly ledger: TestGatewayLedger;
  private readonly simulatorUrl: string | undefined;

  constructor(options: TestGatewayOptions) {
    this.secret = options.secret;
    this.ledger = options.ledger;
    this.simulatorUrl = options.simulatorUrl?.replace(/\/+$/, '');
  }

  async initiate(input: InitiateInput): Promise<InitiateResult> {
    if (!this.simulatorUrl) {
      throw new GatewayRejectedError(
        'The Test Gateway has no simulator page: the checkout app URL is not configured',
      );
    }
    let entry: TestGatewayEntry;
    try {
      entry = await this.ledger.open({
        attemptKey: input.attemptKey,
        amount: input.amount,
        returnUrl: input.returnUrl,
      });
    } catch (error) {
      throw new OutcomeUnknownError(
        `Test Gateway ledger write failed: ${String(error)}`,
      );
    }
    if (entry.amount !== input.amount) {
      throw new GatewayRejectedError(
        `Attempt ${input.attemptKey} was already started for another Amount`,
      );
    }
    const metadata: TestGatewayMetadata = { returnUrl: input.returnUrl };
    return {
      nextAction: {
        type: 'REDIRECT',
        url: `${this.simulatorUrl}/test-gateway/${encodeURIComponent(input.attemptKey)}`,
      },
      providerMetadata: { ...metadata },
      rawPayload: { testGateway: 'initiate', attemptKey: input.attemptKey },
    };
  }

  async query(input: QueryInput): Promise<QueryResult> {
    const entry = await this.read(input.attemptKey);
    return {
      status: entry.status,
      amount: reportedAmount(entry),
      rawPayload: { testGateway: 'query', ...entry },
    };
  }

  async cancel(input: CancelInput): Promise<CancelResult> {
    const entry = await this.read(input.attemptKey);
    // A cancelled attempt can no longer be paid normally; a tester may
    // still choose "paid late" for it.
    if (entry.status === 'PENDING') {
      await this.ledger.record({
        attemptKey: input.attemptKey,
        status: 'FAILED',
        paidAmount: null,
      });
    }
    return {
      rawPayload: { testGateway: 'cancel', attemptKey: input.attemptKey },
    };
  }

  /**
   * A Refund through the Test Gateway always succeeds (the PaymentGateway
   * port has no Refund operation yet; this is what it will call).
   */
  async refund(input: {
    attemptKey: string;
    amount: string;
  }): Promise<{ status: 'SUCCEEDED'; rawPayload: unknown }> {
    await this.read(input.attemptKey);
    return {
      status: 'SUCCEEDED',
      rawPayload: { testGateway: 'refund', ...input },
    };
  }

  async settle(settlement: Settlement): Promise<CallbackInput> {
    await this.ledger.record({
      attemptKey: settlement.attemptKey,
      status: settlement.status,
      paidAmount: settlement.amount,
    });
    const body: TestGatewayCallbackBody = {
      attemptKey: settlement.attemptKey,
      status: settlement.status,
      amount: settlement.amount,
      eventId: randomUUID(),
    };
    const rawBody = new TextEncoder().encode(JSON.stringify(body));
    return {
      rawBody,
      headers: {
        'content-type': 'application/json',
        [SIGNATURE_HEADER]: signBody(this.secret, rawBody),
      },
      query: {},
    };
  }

  async parseCallback(input: CallbackInput): Promise<CallbackResult> {
    const signature = input.headers[SIGNATURE_HEADER];
    if (
      typeof signature !== 'string' ||
      !verifyBody(this.secret, input.rawBody, signature)
    ) {
      throw new InvalidCallbackError(
        'Invalid Test Gateway callback signature',
        ERROR_ACK,
      );
    }
    let body: TestGatewayCallbackBody;
    try {
      body = callbackBodySchema.parse(
        JSON.parse(new TextDecoder().decode(input.rawBody)),
      );
    } catch {
      throw new InvalidCallbackError(
        'Test Gateway callback payload is invalid',
        ERROR_ACK,
      );
    }
    return {
      attemptKey: body.attemptKey,
      status: body.status,
      amount: body.amount,
      providerEventId: body.eventId,
      ack: SUCCESS_ACK,
    };
  }

  private async read(attemptKey: string): Promise<TestGatewayEntry> {
    let entry: TestGatewayEntry | null;
    try {
      entry = await this.ledger.find(attemptKey);
    } catch (error) {
      throw new GatewayUnavailableError(
        `Test Gateway ledger read failed: ${String(error)}`,
      );
    }
    if (!entry) {
      throw new GatewayNotFoundError(
        `The Test Gateway has no attempt ${attemptKey}`,
      );
    }
    return entry;
  }
}

/** A success reports what was paid; anything else, what was asked for. */
function reportedAmount(entry: TestGatewayEntry): string | null {
  return entry.status === 'PENDING'
    ? entry.amount
    : (entry.paidAmount ?? entry.amount);
}

/**
 * Registers the Test Gateway. It runs in Test Mode only; PayBridge generates
 * each Gateway Connection's secret, so an Organization never enters
 * credentials.
 */
export function testGatewayFactory(deps: {
  readonly ledger: TestGatewayLedger;
  readonly simulatorUrl: string | undefined;
}): GatewayPluginFactory<TestGatewayCredentials> {
  return {
    gatewayId: TEST_GATEWAY_ID,
    modes: ['test'],
    generateCredentials: () => ({
      secret: randomBytes(32).toString('base64url'),
    }),
    create: (credentials) => {
      if (typeof credentials?.secret !== 'string' || !credentials.secret) {
        throw new Error('A Test Gateway Connection needs its generated secret');
      }
      return new TestGatewayPlugin({ secret: credentials.secret, ...deps });
    },
  };
}

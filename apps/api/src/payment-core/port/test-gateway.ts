import type { NormalizedStatus } from './normalized-outcome.js';
import type { CallbackInput, PaymentGateway } from './payment-gateway.port.js';

/** The gateway identifier of PayBridge's own Test Gateway (ADR 0012). */
export const TEST_GATEWAY_ID = 'test';

/** How a tester says an attempt at the Test Gateway ended. */
export interface Settlement {
  readonly attemptKey: string;
  readonly status: NormalizedStatus;
  /** The Amount the gateway reports, decimal major units; null for none. */
  readonly amount: string | null;
}

/**
 * A Gateway Plugin whose outcome PayBridge itself decides: the Test Gateway.
 * It declares `capabilities.supportsSettle`. `settle` records the outcome
 * (so `query` answers from it) and returns the signed Callback the gateway
 * sends, for Core to receive through the normal Callback intake.
 */
export interface SettleableGateway extends PaymentGateway {
  settle(settlement: Settlement): Promise<CallbackInput>;
}

export function isSettleableGateway(
  plugin: PaymentGateway,
): plugin is SettleableGateway {
  return (
    plugin.capabilities.supportsSettle === true &&
    typeof (plugin as Partial<SettleableGateway>).settle === 'function'
  );
}

/**
 * What the Test Gateway keeps in an attempt's `providerMetadata`: where the
 * simulator page sends the Customer once an outcome is chosen.
 */
export interface TestGatewayMetadata {
  readonly returnUrl?: string;
}

/** An attempt being started at the Test Gateway. */
export interface TestGatewayOpening {
  readonly attemptKey: string;
  /** The Amount asked for, decimal major units. */
  readonly amount: string;
  readonly returnUrl: string | null;
}

/** The outcome the Test Gateway reports for an attempt. */
export interface TestGatewayOutcomeRecord {
  readonly attemptKey: string;
  readonly status: NormalizedStatus;
  /** The Amount reported as paid, or null. */
  readonly paidAmount: string | null;
}

/** One attempt as the Test Gateway knows it: started, then given an outcome. */
export interface TestGatewayEntry {
  readonly attemptKey: string;
  /** The Amount asked for at `initiate`; null when only an outcome was recorded. */
  readonly amount: string | null;
  readonly returnUrl: string | null;
  /** The outcome the tester chose; PENDING until then. */
  readonly status: NormalizedStatus;
  /** The Amount the outcome reports as paid, or null. */
  readonly paidAmount: string | null;
}

/**
 * The Test Gateway's records, its stand-in for a provider's database. Payment
 * Core owns and stores them (`core_test_gateway_attempts`); the plugin
 * reaches them only through this port. Keyed by Attempt Key, which already
 * belongs to one Organization and Mode: Core finds the attempt's scope
 * itself, and keeps records for Test Mode attempts only.
 */
export abstract class TestGatewayLedger {
  /** Starts an attempt; an attempt already started keeps its record, which is returned. */
  abstract open(opening: TestGatewayOpening): Promise<TestGatewayEntry>;

  abstract find(attemptKey: string): Promise<TestGatewayEntry | null>;

  /** Records the outcome, replacing an earlier one (a late payment after a decline). */
  abstract record(outcome: TestGatewayOutcomeRecord): Promise<void>;
}

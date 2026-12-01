import type { NormalizedStatus } from './normalized-outcome.js';
import type { CallbackInput, PaymentGateway } from './payment-gateway.port.js';

/** The gateway identifier of PayBridge's own Test Gateway (ADR 0012). */
export const TEST_GATEWAY_ID = 'test';

/** How a tester says an attempt at the Test Gateway ended. */
export interface SimulatedOutcome {
  readonly attemptKey: string;
  readonly status: NormalizedStatus;
  /** The Amount the "gateway" reports, decimal major units; null for none. */
  readonly amount: string | null;
}

/**
 * A Gateway Plugin whose outcome PayBridge itself decides: the Test Gateway.
 * `settle` records the outcome (so `query` answers from it) and returns the
 * signed Callback the gateway sends, for Core to receive through the normal
 * Callback intake.
 */
export interface SimulatedGateway extends PaymentGateway {
  settle(outcome: SimulatedOutcome): Promise<CallbackInput>;
}

export function isSimulatedGateway(
  plugin: PaymentGateway,
): plugin is SimulatedGateway {
  return typeof (plugin as Partial<SimulatedGateway>).settle === 'function';
}

/**
 * What the Test Gateway keeps in an attempt's `providerMetadata`: where the
 * simulator page sends the Customer once an outcome is chosen.
 */
export interface TestGatewayMetadata {
  readonly returnUrl?: string;
}

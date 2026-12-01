/** A checkout rule was broken. `code` is the machine-readable error code. */
export abstract class CheckoutError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** A Pricing Plan field is missing or out of range. */
export class InvalidPricingPlanError extends CheckoutError {
  readonly code = 'INVALID_PRICING_PLAN';

  constructor(
    readonly field: string,
    message: string,
  ) {
    super(`${field}: ${message}`);
  }
}

/** No such Pricing Plan in the caller's Organization. */
export class PricingPlanNotFoundError extends CheckoutError {
  readonly code = 'PRICING_PLAN_NOT_FOUND';

  constructor(id: string) {
    super(`Pricing Plan ${id} not found`);
  }
}

/** A Pricing Plan that Payments reference is archived, never deleted. */
export class PricingPlanInUseError extends CheckoutError {
  readonly code = 'PRICING_PLAN_IN_USE';

  constructor(id: string) {
    super(
      `Pricing Plan ${id} has Payments, so it cannot be deleted; archive it instead`,
    );
  }
}

/**
 * Why the checkout cannot sell. Customers see one generic "unavailable"
 * message; the reason is a machine-readable code for the developer.
 */
export const UNAVAILABLE_REASONS = [
  'PRICING_PLAN_NOT_FOUND',
  'PRICING_PLAN_ARCHIVED',
  'ORGANIZATION_SUSPENDED',
  'GATEWAY_NOT_ALLOWED',
  'GATEWAY_NOT_ENABLED',
  /** No PaymentGateway is both allowed by the Pricing Plan and enabled. */
  'NO_GATEWAY_AVAILABLE',
  /** Unknown, deleted or foreign Pricing Table. */
  'PRICING_TABLE_NOT_FOUND',
  /**
   * The Pricing Table exists in the Publishable Key's Organization, but in
   * the other Mode (ADR 0011): unavailable like a deleted one.
   */
  'PRICING_TABLE_MODE_MISMATCH',
  /** Missing, unknown or revoked Publishable Key (identity's guard). */
  'INVALID_PUBLISHABLE_KEY',
  /** The host page's origin is not one of the key's allowed origins. */
  'ORIGIN_NOT_ALLOWED',
] as const;
export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number];

/** The message every "unavailable" answer carries, whatever the reason. */
export const UNAVAILABLE_MESSAGE = 'Payment is not available right now';

/** The checkout cannot sell this, for `reason`. */
export class CheckoutUnavailableError extends CheckoutError {
  readonly code = 'CHECKOUT_UNAVAILABLE';

  constructor(readonly reason: UnavailableReason) {
    super(UNAVAILABLE_MESSAGE);
  }
}

/** No checkout Payment with this id was started with the Organization's keys. */
export class CheckoutPaymentNotFoundError extends CheckoutError {
  readonly code = 'PAYMENT_NOT_FOUND';

  constructor(id: string) {
    super(`Payment ${id} not found`);
  }
}

/** Which limit a burst of checkout starts hit. */
export type RateLimitScope = 'PUBLISHABLE_KEY' | 'CLIENT_IP';

/** Too many checkout Payments started in the current window. */
export class CheckoutRateLimitedError extends CheckoutError {
  readonly code = 'RATE_LIMITED';

  constructor(
    readonly limit: RateLimitScope,
    readonly retryAfterSeconds: number,
  ) {
    super('Too many checkout requests; try again later');
  }
}

/** A Pricing Table field is missing or breaks a rule. */
export class InvalidPricingTableError extends CheckoutError {
  readonly code = 'INVALID_PRICING_TABLE';

  constructor(
    readonly field: string,
    message: string,
  ) {
    super(`${field}: ${message}`);
  }
}

/** No such Pricing Table in the caller's Organization. */
export class PricingTableNotFoundError extends CheckoutError {
  readonly code = 'PRICING_TABLE_NOT_FOUND';

  constructor(id: string) {
    super(`Pricing Table ${id} not found`);
  }
}

/** "Copy to Live" copies a Test Pricing Plan or Pricing Table; nothing is copied Live → Test. */
export class CopyToLiveNeedsTestModeError extends CheckoutError {
  readonly code = 'COPY_TO_LIVE_NEEDS_TEST_MODE';

  constructor() {
    super('Only a Test Pricing Plan or Pricing Table can be copied to Live');
  }
}

/**
 * "Copy to Live" never widens the PaymentGateways a Pricing Plan allows: a
 * plan whose allowed gateways all run in Test only (the Test Gateway) would
 * become a Live plan allowing none, which means every gateway.
 */
export class CopyToLiveNoLiveGatewaysError extends CheckoutError {
  readonly code = 'COPY_TO_LIVE_NO_LIVE_GATEWAYS';

  constructor(readonly pricingPlanId: string) {
    super(
      `Pricing Plan ${pricingPlanId} allows only PaymentGateways that cannot run in Live; allow a Live PaymentGateway before copying it to Live`,
    );
  }
}

/** A Pricing Plan shown in Pricing Tables must leave them before it is deleted. */
export class PricingPlanInPricingTablesError extends CheckoutError {
  readonly code = 'PRICING_PLAN_IN_PRICING_TABLES';

  constructor(id: string) {
    super(
      `Pricing Plan ${id} is shown in Pricing Tables; remove it from them or archive it instead`,
    );
  }
}

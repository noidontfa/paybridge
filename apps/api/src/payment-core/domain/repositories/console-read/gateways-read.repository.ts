import type {
  Mode,
  ReadScope,
} from '../../value-objects/organization-scope.js';

export const CALLBACK_STATUSES = [
  'RECEIVED',
  'PROCESSING',
  'PROCESSED',
  'FAILED',
] as const;
export type CallbackStatus = (typeof CALLBACK_STATUSES)[number];

export interface GatewayCallbackHealth {
  /** Callbacks received since the cutoff, by status (every status present). */
  readonly counts: Record<CallbackStatus, number>;
  /** Latest `receivedAt` among Callbacks since the cutoff, or null when none. */
  readonly lastCallbackAt: Date | null;
}

export interface GatewayConnectionRef {
  readonly id: string;
  readonly mode: Mode;
}

/** Read side of the operator Gateways endpoints (ADR 0005). */
export abstract class GatewaysReadRepository {
  /** Gateway ids that appear on any PaymentTransaction or stored Callback. */
  abstract gatewayIdsWithData(scope: ReadScope): Promise<string[]>;

  /** Gateway Connections in scope (id and Mode), by gateway id. */
  abstract connections(
    scope: ReadScope,
  ): Promise<Map<string, GatewayConnectionRef[]>>;

  abstract callbackHealth(
    scope: ReadScope,
    gatewayId: string,
    since: Date,
  ): Promise<GatewayCallbackHealth>;
}

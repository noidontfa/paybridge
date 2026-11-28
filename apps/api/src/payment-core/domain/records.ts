import type { Mode } from './value-objects/organization-scope.js';
// Records of Core's infrastructure tables (outbox, webhook inbox, idempotency
// keys, raw gateway responses, status transitions), as plain objects. The
// repositories return these; they carry no ORM type.

// --- Status transitions (append-only audit trail) --------------------------

export const STATUS_TRANSITION_ENTITY_TYPES = [
  'PAYMENT',
  'PAYMENT_TRANSACTION',
  'REFUND',
] as const;
export type StatusTransitionEntityType =
  (typeof STATUS_TRANSITION_ENTITY_TYPES)[number];

export interface NewStatusTransition {
  readonly entityType: StatusTransitionEntityType;
  readonly entityId: string;
  /** Null when the entity is created. */
  readonly fromStatus: string | null;
  readonly toStatus: string;
  /** What caused it, e.g. `merchant_cancel`, `webhook`, `expiry_sweep`. */
  readonly trigger: string;
  /** Who caused it, e.g. `merchant`, `system`, an operator id. */
  readonly actor: string;
  /** The Role the acting User held; absent for system and customer actors. */
  readonly actorRole?: string | null;
  /** The acting User's name; absent for system and customer actors. */
  readonly actorName?: string | null;
  readonly reason?: string | null;
}

export interface StatusTransition extends NewStatusTransition {
  readonly id: string;
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  readonly reason: string | null;
  readonly createdAt: Date;
}

// --- Outbox -----------------------------------------------------------------

export const OUTBOX_EVENT_TYPES = [
  'PaymentCreated',
  'PaymentSucceeded',
  'PaymentCancelled',
  'PaymentExpired',
  'PaymentRequiresReview',
] as const;
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export interface NewOutboxEvent {
  /** Generated with `newId()` when omitted. Also the BullMQ job id. */
  readonly id?: string;
  readonly eventType: OutboxEventType;
  readonly paymentId: string;
  readonly payload: unknown;
}

export interface OutboxEvent {
  readonly id: string;
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  readonly eventType: OutboxEventType;
  readonly paymentId: string;
  readonly payload: unknown;
  readonly createdAt: Date;
  readonly publishedAt: Date | null;
}

// --- Webhook inbox ----------------------------------------------------------

/** Stored inbox entries are what the Console calls Callbacks. */
export const WEBHOOK_INBOX_STATUSES = [
  'RECEIVED',
  'PROCESSING',
  'PROCESSED',
  'FAILED',
] as const;
export type WebhookInboxStatus = (typeof WEBHOOK_INBOX_STATUSES)[number];

export interface NewWebhookInboxEntry {
  /** Generated with `newId()` when omitted. */
  readonly id?: string;
  readonly gatewayId: string;
  /** Provider event id when present, otherwise SHA-256 of the raw body. */
  readonly dedupeKey: string;
  readonly providerEventId?: string | null;
  readonly attemptKey?: string | null;
  readonly rawBody: Uint8Array;
  /** Allow-listed per plugin. */
  readonly headers: Readonly<Record<string, unknown>>;
  readonly query: Readonly<Record<string, unknown>>;
}

export interface WebhookInboxEntry {
  readonly id: string;
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  readonly gatewayId: string;
  readonly dedupeKey: string;
  readonly providerEventId: string | null;
  readonly attemptKey: string | null;
  readonly rawBody: Uint8Array;
  readonly headers: Readonly<Record<string, unknown>>;
  readonly query: Readonly<Record<string, unknown>>;
  readonly status: WebhookInboxStatus;
  readonly attempts: number;
  readonly lockedAt: Date | null;
  readonly lastError: string | null;
  readonly receivedAt: Date;
  readonly processedAt: Date | null;
}

// --- Idempotency keys -------------------------------------------------------

export interface NewIdempotencyRecord {
  readonly key: string;
  readonly requestHash: string;
  readonly responseStatus: number;
  readonly responseBody: unknown;
  readonly paymentId: string | null;
  readonly expiresAt: Date;
  /** Default: the database clock. Pass the injected Clock's time. */
  readonly createdAt?: Date;
}

export interface IdempotencyRecord extends Omit<
  NewIdempotencyRecord,
  'createdAt'
> {
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  readonly createdAt: Date;
}

// --- Raw gateway responses --------------------------------------------------

export type GatewayOperation = 'initiate' | 'query' | 'cancel';

export interface NewGatewayRawResponse {
  readonly attemptId: string;
  readonly operation: GatewayOperation;
  /** The provider's original response, never interpreted by Core. */
  readonly payload: unknown;
}

export interface GatewayRawResponse extends NewGatewayRawResponse {
  readonly id: string;
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  readonly createdAt: Date;
}

// The Realtime Update contract (ADR 0017, ADR 0018): what the API publishes,
// what the realtime app reads and sends, and what a browser sends back. Types
// and constants only, with no imports: the API runs this file as TypeScript
// source under Node's type stripping, so it stays erasable and free of browser
// and server code.

/**
 * The Redis channel of every published message. The API and the realtime app
 * both let `REALTIME_CHANNEL` replace it, so that deployments or test runs
 * sharing one Redis do not hear each other.
 */
export const DEFAULT_REALTIME_CHANNEL = 'paybridge:realtime';

// --- Rooms -------------------------------------------------------------------

export type RealtimeMode = 'LIVE' | 'TEST';

/** Where Console sockets of one Organization, viewing one Mode, listen. */
export function organizationRoom(
  organizationId: string,
  mode: RealtimeMode,
): string {
  return `organization:${organizationId}:${mode}`;
}

/** Where a Customer's socket listens: one Payment. */
export function paymentRoom(paymentId: string): string {
  return `payment:${paymentId}`;
}

// --- Realtime Updates ----------------------------------------------------------

export const REALTIME_UPDATE_KINDS = {
  /** A Payment or PaymentTransaction status change. The id is the Payment's. */
  paymentChanged: 'payment.changed',
  /** A Review opened or closed. The id is the Review's. */
  reviewChanged: 'review.changed',
  /** A Webhook delivery attempt ended. The id is the delivery's. */
  webhookDeliveryFinished: 'webhook-delivery.finished',
} as const;

export type RealtimeUpdateKind =
  (typeof REALTIME_UPDATE_KINDS)[keyof typeof REALTIME_UPDATE_KINDS];

/** The Permissions an update published to an Organization+Mode room can need. */
export type RealtimePermission = 'payments:view' | 'webhook-deliveries:view';

/** All a page learns: what changed, never the new data. */
export interface RealtimeUpdate {
  readonly kind: RealtimeUpdateKind;
  readonly id: string;
}

// --- The Redis channel ---------------------------------------------------------

/** One Realtime Update for one room. */
export interface RealtimeUpdateMessage extends RealtimeUpdate {
  readonly type: 'update';
  readonly room: string;
  /** Only sockets whose ticket holds it receive the update. */
  readonly permission?: RealtimePermission;
}

/** Close the open sockets of one User, or of every User of one Organization. */
export type RevocationMessage =
  | { readonly type: 'revocation'; readonly userId: string }
  | { readonly type: 'revocation'; readonly organizationId: string };

/** What is published on the channel, as JSON. */
export type RealtimeChannelMessage = RealtimeUpdateMessage | RevocationMessage;

// --- Connection tickets --------------------------------------------------------

export const TICKET_ISSUER = 'paybridge';
export const TICKET_AUDIENCE = 'realtime';
export const TICKET_LIFETIME_SECONDS = 60;

interface TicketClaims {
  readonly iss: typeof TICKET_ISSUER;
  readonly aud: typeof TICKET_AUDIENCE;
  /** Unique: a ticket opens one connection. */
  readonly jti: string;
  readonly iat: number;
  readonly exp: number;
  readonly org: string;
  readonly mode: RealtimeMode;
}

/** A User's ticket: the socket joins `organizationRoom(org, mode)`. */
export interface ConsoleTicketClaims extends TicketClaims {
  /** The User's id. */
  readonly sub: string;
  readonly role: string;
  readonly permissions: readonly string[];
}

/** A Customer's ticket: the socket joins `paymentRoom(payment)`. */
export interface CheckoutTicketClaims extends TicketClaims {
  readonly payment: string;
}

/** Told apart by `payment`, which only a Checkout ticket has. */
export type ConnectionTicketClaims = ConsoleTicketClaims | CheckoutTicketClaims;

// --- The socket ------------------------------------------------------------------

/** The only message a client sends, and its first. */
export interface AuthMessage {
  readonly type: 'auth';
  readonly ticket: string;
}

/** What the realtime app sends, as JSON. */
export type ServerMessage =
  /** The ticket was accepted: updates for its room arrive from now on. */
  { readonly type: 'ready' } | ({ readonly type: 'update' } & RealtimeUpdate);

/**
 * Why the realtime app closed a socket. Besides these, a socket can end with a
 * standard code (1001 an instance going away, 1011 the ticket could not be
 * checked): reconnect with a fresh ticket.
 */
export const CLOSE_CODES = {
  /** No auth message in time. */
  authTimeout: 4001,
  /** The first message was not an auth message. */
  invalidAuthMessage: 4002,
  /** Not signed by a published key, or not a connection ticket at all. */
  badSignature: 4003,
  wrongAudience: 4004,
  ticketExpired: 4005,
  ticketReused: 4006,
  /** The page's origin may not connect. Do not retry. */
  originRefused: 4007,
  /** The socket's longest life is over. Reconnect with a fresh ticket. */
  lifetimeEnded: 4008,
  /** The User's or the Organization's sessions were revoked. */
  revoked: 4009,
} as const;

export type CloseCode = (typeof CLOSE_CODES)[keyof typeof CLOSE_CODES];

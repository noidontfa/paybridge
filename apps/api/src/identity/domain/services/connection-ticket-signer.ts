import type { Mode } from '../../../common/organization-scope.js';
import type { UserRole } from '../entities/user.js';
import type { Permission } from '../permissions.js';

/** A ticket is only good for connecting shortly after it is signed (ADR 0018). */
export const CONNECTION_TICKET_TTL_SECONDS = 60;

/** What a Console connection ticket is signed for. */
export interface ConsoleTicket {
  readonly userId: string;
  readonly role: UserRole;
  /** For a Super Admin, the Organization they are viewing. */
  readonly organizationId: string;
  readonly mode: Mode;
  readonly permissions: readonly Permission[];
}

/** What a Checkout connection ticket is signed for. */
export interface CheckoutTicket {
  readonly paymentId: string;
  readonly organizationId: string;
  readonly mode: Mode;
}

// The claims as they appear in the signed JWT: what the realtime app reads.

interface ConnectionTicketClaims {
  readonly iss: string;
  readonly aud: 'realtime';
  /** Unique per ticket, so that a ticket can be claimed once. */
  readonly jti: string;
  readonly iat: number;
  readonly exp: number;
  readonly org: string;
  readonly mode: Mode;
}

export interface ConsoleTicketClaims extends ConnectionTicketClaims {
  /** The User. */
  readonly sub: string;
  readonly role: UserRole;
  readonly permissions: readonly Permission[];
}

export interface CheckoutTicketClaims extends ConnectionTicketClaims {
  /** The Payment. */
  readonly payment: string;
}

/**
 * Signs the connection tickets the realtime app accepts, with the key that
 * signs login tokens, so the published JWKS verifies both. The API never
 * accepts a ticket as a login token.
 */
export abstract class ConnectionTicketSigner {
  abstract signConsoleTicket(ticket: ConsoleTicket, now: Date): string;
  abstract signCheckoutTicket(ticket: CheckoutTicket, now: Date): string;
}

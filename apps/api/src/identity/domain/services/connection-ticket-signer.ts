import type { Mode } from '../../../common/organization-scope.js';
import type { UserRole } from '../entities/user.js';
import type { Permission } from '../permissions.js';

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

/**
 * Signs the connection tickets the realtime app accepts, with the key that
 * signs login tokens, so the published JWKS verifies both. The API never
 * accepts a ticket as a login token. The claims in the signed JWT, and the
 * ticket's lifetime, are in `@paybridge/realtime/contract`.
 */
export abstract class ConnectionTicketSigner {
  abstract signConsoleTicket(ticket: ConsoleTicket, now: Date): string;
  abstract signCheckoutTicket(ticket: CheckoutTicket, now: Date): string;
}

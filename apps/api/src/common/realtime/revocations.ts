import type { RevocationMessage } from '@paybridge/realtime/contract';

/**
 * Close every open socket of this User (ADR 0018). Publish it once the change
 * that ends the User's access has committed.
 */
export const revokeUser = (userId: string): RevocationMessage => ({
  type: 'revocation',
  userId,
});

/** Close every open Console socket of this Organization's Users. */
export const revokeOrganization = (
  organizationId: string,
): RevocationMessage => ({ type: 'revocation', organizationId });

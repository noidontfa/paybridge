import {
  organizationRoom,
  paymentRoom,
  REALTIME_UPDATE_KINDS,
} from '@paybridge/realtime/contract';
import type { OrganizationScope } from '../domain/value-objects/organization-scope.js';
import type { Repositories } from '../domain/repositories/repositories.js';

/**
 * *Payment changed*, raised with every status transition of a Payment or of
 * one of its attempts, a new one included: for the Organization's Users who
 * may view Payments, and for the Customer of this Payment.
 */
export function raisePaymentChanged(
  repos: Repositories,
  scope: Pick<OrganizationScope, 'organizationId' | 'mode'>,
  paymentId: string,
): void {
  const update = {
    type: 'update',
    kind: REALTIME_UPDATE_KINDS.paymentChanged,
    id: paymentId,
  } as const;
  repos.realtime.raise(
    {
      ...update,
      room: organizationRoom(scope.organizationId, scope.mode),
      permission: 'payments:view',
    },
    { ...update, room: paymentRoom(paymentId) },
  );
}

/**
 * *Review opened/closed*, raised when an attempt moves into or out of
 * `REQUIRES_REVIEW`: for the Organization's Users who may view Payments. The id
 * is the Review's, which is the attempt's.
 */
export function raiseReviewChanged(
  repos: Repositories,
  scope: Pick<OrganizationScope, 'organizationId' | 'mode'>,
  attemptId: string,
): void {
  repos.realtime.raise({
    type: 'update',
    kind: REALTIME_UPDATE_KINDS.reviewChanged,
    id: attemptId,
    room: organizationRoom(scope.organizationId, scope.mode),
    permission: 'payments:view',
  });
}

import {
  organizationRoom,
  type RealtimeUpdateMessage,
} from '@paybridge/realtime/contract';
import type { OrganizationScope } from '../../payment-core/port/organization-scope.js';

/**
 * *Webhook delivery finished*: an attempt of the delivery has been recorded.
 * It goes to the delivery's Organization+Mode room, to Users who may view
 * Webhook deliveries.
 */
export function deliveryFinished(
  scope: OrganizationScope,
  deliveryId: string,
): RealtimeUpdateMessage {
  return {
    type: 'update',
    room: organizationRoom(scope.organizationId, scope.mode),
    kind: 'webhook-delivery.finished',
    id: deliveryId,
    permission: 'webhook-deliveries:view',
  };
}

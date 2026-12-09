import {
  organizationRoom,
  REALTIME_UPDATE_KINDS,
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
    kind: REALTIME_UPDATE_KINDS.webhookDeliveryFinished,
    id: deliveryId,
    permission: 'webhook-deliveries:view',
  };
}

/**
 * What each kind of Realtime Update makes the Console read again. To make
 * another view live, add its kind's query keys here and give its queries
 * `refetchInterval: LIVE_REFETCH_INTERVAL_MS` (`./polling.ts`). A reconnect
 * needs nothing: everything shown is read again.
 */
import type { RealtimeUpdate, RealtimeUpdateKind } from '@paybridge/realtime/client';
import type { QueryKey } from '@tanstack/react-query';
import { paymentKeys } from '@/features/payments/hooks/payments';
import { reviewKeys } from '@/features/reviews/hooks/reviews';
import { webhookDeliveryKeys } from '@/features/webhooks/hooks/webhook-deliveries';
import { webhookEndpointKeys } from '@/features/webhooks/hooks/webhook-endpoints';

const LIVE_VIEWS: Partial<Record<RealtimeUpdateKind, (id: string) => QueryKey[]>> = {
  'payment.changed': (id) => [paymentKeys.lists(), paymentKeys.detail(id)],
  // The update's id is the attempt's, and Review detail reads its Payment, which
  // is keyed by another id: read every Payment again (the sidebar badge is in
  // `reviewKeys`).
  'review.changed': () => [reviewKeys.all, paymentKeys.all],
  // Deliveries list, detail and a Payment's deliveries share one key; an
  // endpoint's health is read from its latest attempts.
  'webhook-delivery.finished': () => [webhookDeliveryKeys.all, webhookEndpointKeys.all],
};

export function queryKeysFor({ kind, id }: RealtimeUpdate): QueryKey[] {
  return LIVE_VIEWS[kind]?.(id) ?? [];
}

/**
 * What each kind of Realtime Update makes the Console read again. To make
 * another view live, add its kind's query keys here and give its queries
 * `refetchInterval: LIVE_REFETCH_INTERVAL_MS` (`./polling.ts`). A reconnect
 * needs nothing: everything shown is read again.
 */
import type { RealtimeUpdate, RealtimeUpdateKind } from '@paybridge/realtime/client';
import type { QueryKey } from '@tanstack/react-query';
import { paymentKeys } from '@/features/payments/hooks/payments';

const LIVE_VIEWS: Partial<Record<RealtimeUpdateKind, (id: string) => QueryKey[]>> = {
  'payment.changed': (id) => [paymentKeys.lists(), paymentKeys.detail(id)],
};

export function queryKeysFor({ kind, id }: RealtimeUpdate): QueryKey[] {
  return LIVE_VIEWS[kind]?.(id) ?? [];
}

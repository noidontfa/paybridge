'use client';

/**
 * Query keys and hooks for Payments. One key factory per resource, so a
 * mutation can invalidate precisely (ticket 06 invalidates `paymentKeys.detail`).
 */
import { useQuery } from '@tanstack/react-query';
import { getOperatorPayment } from '../api';
import { LIVE_REFETCH_INTERVAL_MS } from '@/features/realtime/utils/polling';

export const paymentKeys = {
  all: ['payments'] as const,
  /** Every list, whatever its filters. */
  lists: () => [...paymentKeys.all, 'list'] as const,
  detail: (id: string) => [...paymentKeys.all, 'detail', id] as const,
};

export function usePayment(id: string) {
  return useQuery({
    queryKey: paymentKeys.detail(id),
    queryFn: ({ signal }) => getOperatorPayment(id, signal),
    refetchInterval: LIVE_REFETCH_INTERVAL_MS,
  });
}

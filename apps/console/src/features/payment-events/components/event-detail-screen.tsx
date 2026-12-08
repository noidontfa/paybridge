'use client';

import Link from 'next/link';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { CopyButton } from '@/components/shared/copy-button';
import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import { Details, ViewPanel } from '@/components/shared/view-panel';
import { Skeleton } from '@/components/ui/skeleton';
import { isApiError } from '@/services/errors';
import { usePaymentEvent } from '@/features/payment-events/hooks/queries';
import { paymentHref } from './events-columns';

/** One Payment Event: what it is, when it was emitted and relayed, and the payload downstream systems receive. */
export function EventDetailScreen({ id }: { id: string }) {
  const { data, error, isPending, refetch } = usePaymentEvent(id);

  if (isPending && !error) {
    return (
      <div role="status" aria-label="Loading Payment Event" className="flex flex-col gap-4 px-4 pb-6">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-4 pb-4">
        {isApiError(error) && error.isNotFound ? (
          <NotFoundState title="Payment Event not found" description={`No Payment Event has the id ${id}. Check the link and try again.`} />
        ) : (
          <ErrorState error={error} onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  const payload = JSON.stringify(data.payload, null, 2);
  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <ViewPanel title="Details" label="Payment Event summary">
        <Details
          className="lg:grid-cols-4"
          items={[
            { label: 'Type', value: <StatusBadge kind="event" value={data.type} /> },
            {
              label: 'Payment',
              value: (
                <Link href={paymentHref(data.paymentId)} className="font-mono break-all underline-offset-4 hover:underline">
                  {data.paymentId}
                </Link>
              ),
            },
            { label: 'Created', value: <TimeText iso={data.createdAt} /> },
            {
              label: 'Published',
              value: data.publishedAt ? (
                <TimeText iso={data.publishedAt} />
              ) : (
                <span className="inline-flex w-fit rounded-md bg-warning-subtle px-1.5 py-0.5 text-xs font-medium text-warning">
                  Unpublished
                </span>
              ),
            },
          ]}
        />
      </ViewPanel>

      <ViewPanel title="Payload" actions={<CopyButton value={payload} label="payload" />}>
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed">{payload}</pre>
      </ViewPanel>
    </div>
  );
}

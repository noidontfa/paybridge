'use client';

import Link from 'next/link';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import { Details, ViewPanel } from '@/components/shared/view-panel';
import { Skeleton } from '@/components/ui/skeleton';
import { isApiError } from '@/services/errors';
import { CALLBACK_STATUSES } from '@/features/callbacks/api';
import { humanizeCode } from '@/utils/format';
import { useGateway } from '@/features/gateways/hooks/queries';
import { GatewayFacts } from './gateway-summary';

const linkClass = 'text-sm font-medium underline-offset-4 hover:underline';

export function GatewayDetailScreen({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useGateway(id);

  if (isPending && !error) {
    return (
      <div role="status" aria-label="Loading gateway" className="flex flex-col gap-4 px-4 pb-6">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-4 pb-4">
        {isApiError(error) && error.isNotFound ? (
          <NotFoundState title="Gateway not found" description={`No PaymentGateway has the id ${id}. Check the link and try again.`} />
        ) : (
          <ErrorState error={error} onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  const gatewayId = encodeURIComponent(data.id);
  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <ViewPanel title="Details" label="Gateway summary">
        <Details items={[{ label: 'Gateway', value: data.id }]} />
        <GatewayFacts gateway={data} />
      </ViewPanel>

      <ViewPanel title="Callbacks in the last 24 hours">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {CALLBACK_STATUSES.map((status) => (
            <div key={status} className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                <StatusBadge kind="callback" value={status} />
              </dt>
              <dd className="text-2xl font-semibold tabular-nums">{data.callbackCounts[status]}</dd>
            </div>
          ))}
        </dl>
      </ViewPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <ViewPanel title="Last Callback">
          {data.lastCallbackAt ? (
            <p className="text-sm">
              <TimeText iso={data.lastCallbackAt} />
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No Callback received yet</p>
          )}
        </ViewPanel>

        <ViewPanel title="Recent gateway errors">
          {data.recentErrors.length === 0 ? (
            <p className="text-sm text-muted-foreground">No gateway errors in the last 24 hours</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {data.recentErrors.map((e) => (
                <li key={e.category} className="flex items-center justify-between gap-2">
                  <span>{humanizeCode(e.category)}</span>
                  <span className="font-semibold tabular-nums">{e.count}</span>
                </li>
              ))}
            </ul>
          )}
        </ViewPanel>
      </div>

      <nav aria-label="Related" className="flex flex-wrap gap-x-6 gap-y-2">
        <Link href={`/payments?gatewayId=${gatewayId}`} className={linkClass}>
          View Payments
        </Link>
        <Link href={`/callbacks?gatewayId=${gatewayId}`} className={linkClass}>
          View Callbacks
        </Link>
        <Link href={`/callbacks?gatewayId=${gatewayId}&status=FAILED`} className={linkClass}>
          View failed Callbacks
        </Link>
      </nav>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { CopyButton } from '@/components/shared/copy-button';
import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import { Copyable, Details, ViewPanel } from '@/components/shared/view-panel';
import { Skeleton } from '@/components/ui/skeleton';
import { isApiError } from '@/services/errors';
import type { CallbackDetail } from '@/features/callbacks/api';
import { useCallback } from '@/features/callbacks/hooks/queries';

/** JSON objects and arrays are pretty-printed; anything else is shown exactly as received. */
export function formatBody(raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) return JSON.stringify(parsed, null, 2);
  } catch {
    // not JSON
  }
  return raw;
}

function Pairs({ label, pairs, empty }: { label: string; pairs: Record<string, string>; empty: string }) {
  const entries = Object.entries(pairs);
  return (
    <ViewPanel title={label}>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[minmax(8rem,max-content)_1fr]">
          {entries.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="font-mono text-xs text-muted-foreground">{name}</dt>
              <dd className="font-mono text-xs break-all">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </ViewPanel>
  );
}

function PaymentLink({ callback }: { callback: CallbackDetail }) {
  if (callback.paymentId) {
    return (
      <Link href={`/payments/${encodeURIComponent(callback.paymentId)}`} className="font-medium underline-offset-4 hover:underline">
        View Payment
      </Link>
    );
  }
  return (
    <span className="text-muted-foreground">
      {callback.attemptKey ? 'The Attempt Key matches no PaymentTransaction.' : 'This Callback names no Attempt Key.'}
    </span>
  );
}

export function CallbackDetailScreen({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useCallback(id);

  if (isPending && !error) {
    return (
      <div role="status" aria-label="Loading Callback" className="flex flex-col gap-4 px-4 pb-6">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-4 pb-4">
        {isApiError(error) && error.isNotFound ? (
          <NotFoundState title="Callback not found" description={`No Callback has the id ${id}. Check the link and try again.`} />
        ) : (
          <ErrorState error={error} onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <ViewPanel title="Details" label="Callback summary">
        <Details
          className="lg:grid-cols-3"
          items={[
            { label: 'Gateway', value: data.gatewayId },
            { label: 'Status', value: <StatusBadge kind="callback" value={data.status} /> },
            { label: 'Callback id', value: <Copyable value={data.id} label="Callback id" /> },
            {
              label: 'Provider event id',
              value: data.providerEventId ? (
                <Copyable value={data.providerEventId} label="provider event id" />
              ) : (
                <span className="text-muted-foreground">No event id</span>
              ),
            },
            {
              label: 'Attempt Key',
              value: data.attemptKey ? (
                <Copyable value={data.attemptKey} label="Attempt Key" />
              ) : (
                <span className="text-muted-foreground">None</span>
              ),
            },
            { label: 'Delivery attempts', value: <span className="tabular-nums">{data.attempts}</span> },
            { label: 'Received', value: <TimeText iso={data.receivedAt} /> },
            {
              label: 'Processed',
              value: data.processedAt ? <TimeText iso={data.processedAt} /> : <span className="text-muted-foreground">Not processed</span>,
            },
            { label: 'Payment', value: <PaymentLink callback={data} /> },
          ]}
        />
      </ViewPanel>

      {data.lastError && (
        <ViewPanel title="Last error" tone="destructive">
          <p className="font-mono text-sm break-words whitespace-pre-wrap">{data.lastError}</p>
        </ViewPanel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Pairs label="Headers" pairs={data.headers} empty="No headers were stored." />
        <Pairs label="Query" pairs={data.query} empty="The request had no query string." />
      </div>

      <ViewPanel title="Raw body" actions={data.rawBody !== '' && <CopyButton value={data.rawBody} label="raw body" />}>
        {/* React escapes the text: a body is never parsed as HTML. */}
        {data.rawBody === '' ? (
          <p className="text-sm text-muted-foreground">The request had no body.</p>
        ) : (
          <pre className="max-h-[32rem] overflow-auto rounded-lg bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap">{formatBody(data.rawBody)}</pre>
        )}
      </ViewPanel>
    </div>
  );
}

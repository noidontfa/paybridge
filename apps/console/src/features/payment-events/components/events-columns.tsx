import Link from 'next/link';
import { createDataTableColumnHelper, type DataTableColumns } from '@/components/shared/data-table/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import type { PaymentEventSummary } from '@/features/payment-events/api';

const column = createDataTableColumnHelper<PaymentEventSummary>();

export const eventHref = (event: { id: string }) => `/events/${encodeURIComponent(event.id)}`;
export const paymentHref = (paymentId: string) => `/payments/${encodeURIComponent(paymentId)}`;

/** The outbox is newest first from the server, so no column sorts. */
export const eventColumns: DataTableColumns<PaymentEventSummary> = column.columns([
  column.accessor('type', {
    id: 'type',
    header: 'Type',
    enableSorting: false,
    cell: ({ row }) => (
      <Link href={eventHref(row.original)} className="inline-flex underline-offset-4 hover:underline focus-visible:underline">
        <StatusBadge kind="event" value={row.original.type} />
      </Link>
    ),
  }),
  column.accessor('paymentId', {
    id: 'paymentId',
    header: 'Payment',
    enableSorting: false,
    cell: ({ row }) => (
      <Link
        href={paymentHref(row.original.paymentId)}
        title={row.original.paymentId}
        className="block max-w-48 truncate underline-offset-4 hover:underline focus-visible:underline"
      >
        {row.original.paymentId}
      </Link>
    ),
  }),
  column.accessor('createdAt', {
    id: 'createdAt',
    header: 'Created',
    enableSorting: false,
    cell: ({ row }) => <TimeText compact iso={row.original.createdAt} />,
  }),
  column.accessor('publishedAt', {
    id: 'publishedAt',
    header: 'Published',
    enableSorting: false,
    cell: ({ row }) =>
      row.original.publishedAt ? (
        <TimeText compact iso={row.original.publishedAt} />
      ) : (
        <span className="inline-flex rounded-md bg-warning-subtle px-1.5 py-0.5 text-xs font-medium text-warning">
          Unpublished
        </span>
      ),
  }),
]);

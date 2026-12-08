import Link from 'next/link';
import { ArrowRightIcon } from 'lucide-react';
import { createDataTableColumnHelper, type DataTableColumns } from '@/components/shared/data-table/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import type { StatusTransitionEntityType } from '@/features/payments/schemas';
import type { AuditEntry } from '@/features/payments/status-transitions';
import { actorText } from '@/features/auth/utils/actor';

export const ENTITY_TYPE_LABELS: Record<StatusTransitionEntityType, string> = {
  PAYMENT: 'Payment',
  PAYMENT_TRANSACTION: 'PaymentTransaction',
  REFUND: 'Refund',
};

export const auditPaymentHref = (entry: AuditEntry) =>
  entry.paymentId ? `/payments/${encodeURIComponent(entry.paymentId)}` : null;

/** Which status vocabulary a row's from and to statuses use. */
function badgeKind(entityType: StatusTransitionEntityType) {
  return entityType === 'PAYMENT' ? 'payment' : 'transaction';
}

const column = createDataTableColumnHelper<AuditEntry>();

/** The audit log is newest first from the server, so no column sorts. */
export const auditColumns: DataTableColumns<AuditEntry> = column.columns([
  column.accessor('createdAt', {
    id: 'createdAt',
    header: 'Time',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="font-medium">
        <TimeText compact iso={row.original.createdAt} />
      </span>
    ),
  }),
  column.accessor('entityType', {
    id: 'entityType',
    header: 'Entity',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="flex items-center gap-2">
        {ENTITY_TYPE_LABELS[row.original.entityType]}
        <span title={row.original.entityId} className="block max-w-24 truncate text-muted-foreground">
          {row.original.entityId}
        </span>
      </span>
    ),
  }),
  column.display({
    id: 'change',
    header: 'Change',
    enableSorting: false,
    cell: ({ row }) => {
      const { entityType, fromStatus, toStatus } = row.original;
      const kind = badgeKind(entityType);
      return (
        <span className="flex items-center gap-1.5">
          {fromStatus ? <StatusBadge kind={kind} value={fromStatus} /> : <span className="text-muted-foreground">None</span>}
          <ArrowRightIcon aria-hidden className="size-3.5 text-muted-foreground" />
          <StatusBadge kind={kind} value={toStatus} />
        </span>
      );
    },
  }),
  column.accessor('trigger', {
    id: 'trigger',
    header: 'Trigger',
    enableSorting: false,
    cell: ({ row }) => row.original.trigger,
  }),
  column.accessor('actor', {
    id: 'actor',
    header: 'Actor',
    enableSorting: false,
    cell: ({ row }) => actorText(row.original),
  }),
  column.accessor('reason', {
    id: 'note',
    header: 'Note',
    enableSorting: false,
    cell: ({ row }) =>
      row.original.reason ? <span className="block max-w-72 whitespace-normal">{row.original.reason}</span> : <span className="text-muted-foreground">-</span>,
  }),
  column.display({
    id: 'payment',
    header: 'Payment',
    enableSorting: false,
    cell: ({ row }) => {
      const href = auditPaymentHref(row.original);
      return href ? (
        <Link href={href} title={row.original.paymentId ?? undefined} className="block max-w-28 truncate underline-offset-4 hover:underline focus-visible:underline">
          {row.original.paymentId}
        </Link>
      ) : null;
    },
  }),
]);

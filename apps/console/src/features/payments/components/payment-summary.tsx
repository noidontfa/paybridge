import Link from 'next/link';
import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import { Copyable, Details, ViewPanel } from '@/components/shared/view-panel';
import type { CheckoutOrigin, OperatorPayment } from '@/features/payments/schemas';
import { formatMoney } from '@/utils/format';

export function PaymentSummary({ payment }: { payment: OperatorPayment }) {
  return (
    <ViewPanel title="Details" label="Payment summary">
      <Details
        className="lg:grid-cols-3"
        items={[
          { label: 'Amount', value: <span className="tabular-nums">{formatMoney(payment.amount)}</span> },
          { label: 'Status', value: <StatusBadge kind="payment" value={payment.status} /> },
          { label: 'Payment id', value: <Copyable value={payment.id} label="Payment id" /> },
          { label: 'Upstream Reference', value: <Copyable value={payment.upstreamReference} label="Upstream Reference" /> },
          { label: 'Payment Expiry', value: <TimeText iso={payment.expiresAt} /> },
          { label: 'Created', value: <TimeText iso={payment.createdAt} /> },
          { label: 'Updated', value: <TimeText iso={payment.updatedAt} /> },
        ]}
      />
      {payment.checkoutOrigin && <CheckoutOriginFields origin={payment.checkoutOrigin} />}
    </ViewPanel>
  );
}

/** Where a Payment from the Embedded Checkout came from: its Pricing Plan (name at purchase) and Customer. */
function CheckoutOriginFields({ origin }: { origin: CheckoutOrigin }) {
  return (
    <div role="group" aria-label="Embedded Checkout" className="border-t pt-4">
      <h3 className="mb-3 text-sm font-medium">Embedded Checkout</h3>
      <Details
        className="lg:grid-cols-3"
        items={[
          {
            label: 'Pricing Plan (name at purchase)',
            value: (
              <Link href={`/pricing-plans/${origin.pricingPlanId}`} className="underline-offset-4 hover:underline">
                {origin.pricingPlanName}
              </Link>
            ),
          },
          {
            label: 'Customer Reference',
            value: origin.customerReference ? (
              <Copyable value={origin.customerReference} label="Customer Reference" />
            ) : (
              <span className="text-muted-foreground">None</span>
            ),
          },
          {
            label: 'Customer email',
            value: origin.customerEmail ?? <span className="text-muted-foreground">None</span>,
          },
        ]}
      />
    </div>
  );
}

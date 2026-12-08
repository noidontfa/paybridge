import { StatusBadge } from '@/components/shared/status-badge';
import { TimeText } from '@/components/shared/time-text';
import { Copyable, Details, ViewPanel } from '@/components/shared/view-panel';
import type { OperatorAttempt, OperatorPayment } from '@/features/payments/schemas';
import { humanizeCode } from '@/utils/format';
import { ReviewPanel } from '@/features/reviews/components/review-panel';
import { StatusHistory } from './status-history';

/** Every PaymentTransaction of a Payment, oldest first, with gateway switches called out. */
export function TransactionTimeline({
  attempts,
  payment,
}: {
  attempts: OperatorAttempt[];
  payment: Pick<OperatorPayment, 'id' | 'status' | 'amount' | 'currency'>;
}) {
  return (
    <ViewPanel title="PaymentTransactions">
      {attempts.length === 0 ? (
        <p className="text-sm text-muted-foreground">No PaymentTransaction has been started for this Payment.</p>
      ) : (
        <ol aria-label="PaymentTransactions" className="flex flex-col gap-3">
          {attempts.map((attempt, index) => {
            const previous = attempts[index - 1];
            const switchedFrom = previous && previous.gatewayId !== attempt.gatewayId ? previous.gatewayId : undefined;
            return (
              <li
                key={attempt.id}
                aria-label={`PaymentTransaction ${index + 1}`}
                className="flex flex-col gap-3 rounded-lg border p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-medium">{attempt.gatewayId}</span>
                  <StatusBadge kind="transaction" value={attempt.status} />
                  {switchedFrom && <span className="text-xs text-muted-foreground">Switched from {switchedFrom}</span>}
                </div>
                <Details
                  className="lg:grid-cols-3"
                  items={[
                    { label: 'Attempt Key', value: <Copyable value={attempt.id} label="Attempt Key" /> },
                    {
                      label: 'Provider Reference',
                      value: attempt.providerRef ? (
                        <Copyable value={attempt.providerRef} label="Provider Reference" />
                      ) : (
                        <span className="text-muted-foreground">None yet</span>
                      ),
                    },
                    {
                      label: 'NextAction',
                      value: attempt.nextAction ? humanizeCode(attempt.nextAction.type) : <span className="text-muted-foreground">None</span>,
                    },
                    { label: 'Started', value: <TimeText iso={attempt.createdAt} /> },
                    { label: 'Updated', value: <TimeText iso={attempt.updatedAt} /> },
                  ]}
                />
                <ReviewPanel attempt={attempt} payment={payment} />
                <div className="flex flex-col gap-1">
                  <h3 className="text-xs font-medium text-muted-foreground">Status history</h3>
                  <StatusHistory transitions={attempt.transitions} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </ViewPanel>
  );
}

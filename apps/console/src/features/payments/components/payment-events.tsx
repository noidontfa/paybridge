import { Badge } from '@paybridge/ui/components/badge';
import { TimeText } from '@/components/shared/time-text';
import { ViewPanel } from '@/components/shared/view-panel';
import type { PaymentEvent } from '@/features/payments/schemas';

/** The Payment Events Core emitted for this Payment, oldest first. */
export function PaymentEvents({ events }: { events: PaymentEvent[] }) {
  return (
    <ViewPanel title="Payment Events">
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">No Payment Events yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {events.map((event) => (
            <li key={event.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm">
              <span className="font-mono">{event.type}</span>
              <TimeText iso={event.createdAt} />
              <Badge variant="outline">{event.publishedAt ? 'Published' : 'Unpublished'}</Badge>
            </li>
          ))}
        </ul>
      )}
    </ViewPanel>
  );
}

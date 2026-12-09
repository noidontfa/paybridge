import type { RealtimeUpdateMessage } from '@paybridge/realtime/contract';
import type { RealtimePublisher } from './realtime-publisher.js';

/**
 * Where work that writes raises its Realtime Updates. Bound to a transaction,
 * they are held until it commits; outside one, raise only after the write has
 * succeeded and they are published at once.
 */
export interface RealtimeUpdates {
  raise(...updates: RealtimeUpdateMessage[]): void;
}

/** For writes made outside a transaction. */
export function publishAtOnce(publisher: RealtimePublisher): RealtimeUpdates {
  return { raise: (...updates) => publisher.publish(updates) };
}

/**
 * Runs `transaction`, which resolves once it has committed, and then publishes
 * what its work raised, each update once. A transaction that throws publishes
 * nothing. The updates are held per call, so concurrent calls never mix.
 */
export async function publishAfterCommit<T>(
  publisher: RealtimePublisher,
  transaction: (updates: RealtimeUpdates) => Promise<T>,
): Promise<T> {
  const raised = new Map<string, RealtimeUpdateMessage>();
  const result = await transaction({
    raise: (...updates) => {
      for (const update of updates) {
        raised.set(`${update.room} ${update.kind} ${update.id}`, update);
      }
    },
  });
  if (raised.size > 0) publisher.publish([...raised.values()]);
  return result;
}

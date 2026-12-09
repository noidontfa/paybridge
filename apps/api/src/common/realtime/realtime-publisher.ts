import type { RealtimeChannelMessage } from '@paybridge/realtime/contract';

/**
 * Sends messages to the realtime app (ADR 0017), best-effort: `publish`
 * returns at once and never throws, and a message that cannot be sent is
 * logged and dropped. Call it only for changes already committed; work inside
 * a transaction raises through `RealtimeUpdates` instead.
 *
 * Nest injects it by this abstract class.
 */
export abstract class RealtimePublisher {
  abstract publish(messages: readonly RealtimeChannelMessage[]): void;
}

/** Publishes nothing: for a runner built outside the application. */
export const NO_REALTIME: RealtimePublisher = { publish: () => {} };

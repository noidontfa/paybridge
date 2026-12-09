// When a page that waits for its Payment reads it again: at once on a Realtime
// Update, on connecting and on reconnecting, and otherwise by polling, which
// stays as the safety net since an update may be lost (ADR 0017). The reads are
// the page's own, one at a time. Next.js compiles this file.
import {
  startRealtimeClient,
  type RealtimeClient,
  type StartRealtimeClient,
} from '@paybridge/realtime/client';
import type { CheckoutPayment } from '../shared/api';

/** Without the realtime app: how often the page asks. */
export const POLL_INTERVAL_MS = 2_000;
/** While connected, for the update that never arrives. */
const CONNECTED_POLL_INTERVAL_MS = 30_000;

/** What a page that follows its Payment is told about the realtime app. */
export interface RealtimeSettings {
  /** Its address as browsers reach it, `ws://` or `wss://` (null: only poll). */
  readonly realtimeUrl: string | null;
  /** Default: the real client. */
  readonly startRealtime?: StartRealtimeClient;
}

export interface PaymentWatch {
  /**
   * Resolves when the Payment is due to be read again, at the latest after
   * `atMostMs`. A change announced since the last time, so during the read that
   * followed it, makes it due at once. Resolves too once stopped.
   */
  due(atMostMs?: number): Promise<void>;
  stop(): void;
}

export interface WatchInput extends RealtimeSettings {
  /** The Payment as just read, with the ticket for the first connection. */
  readonly payment: CheckoutPayment;
  /** Reads the Payment again, for the ticket of every later connection. */
  readonly read: () => Promise<CheckoutPayment>;
}

export function watchPayment({
  realtimeUrl,
  startRealtime = startRealtimeClient,
  payment,
  read,
}: WatchInput): PaymentWatch {
  let connected = false;
  let changed = false;
  let stopped = false;
  let client: RealtimeClient | undefined;
  // Of the wait under way, if any.
  let wake: (() => void) | undefined;
  let rearm: (() => void) | undefined;

  function change(): void {
    changed = true;
    wake?.();
  }

  let unused = payment.realtimeTicket;
  if (realtimeUrl && unused) {
    client = startRealtime({
      url: realtimeUrl,
      async fetchTicket() {
        // A ticket opens one connection: each is handed over once.
        const ticket = unused ?? (await read()).realtimeTicket;
        unused = undefined;
        if (!ticket) throw new Error('The Payment came without a ticket.');
        return ticket;
      },
      onUpdate: change,
      onReconnected: change,
      onConnectionChange(now) {
        connected = now;
        // What changed before the connection was up is announced by nothing.
        if (now) change();
        else rearm?.();
      },
    });
  }

  return {
    due(atMostMs = Infinity) {
      return new Promise((resolve) => {
        const since = Date.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const done = () => {
          clearTimeout(timer);
          wake = rearm = undefined;
          changed = false;
          resolve();
        };
        if (changed || stopped) return done();
        wake = done;
        rearm = () => {
          clearTimeout(timer);
          const interval = connected
            ? CONNECTED_POLL_INTERVAL_MS
            : POLL_INTERVAL_MS;
          const left = atMostMs - (Date.now() - since);
          timer = setTimeout(done, Math.max(0, Math.min(interval, left)));
        };
        rearm();
      });
    },
    stop() {
      stopped = true;
      client?.stop();
      wake?.();
    },
  };
}

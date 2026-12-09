// The browser client of the realtime app, shared by Console and Checkout
// (ADR 0017, ADR 0018). It needs the browser's `WebSocket` and nothing else, at
// run time not even the contract: those imports are of types only.
import type {
  AuthMessage,
  CLOSE_CODES,
  RealtimeUpdate,
  ServerMessage,
} from './contract.js';

export type { RealtimeUpdate, RealtimeUpdateKind } from './contract.js';

export interface RealtimeClientOptions {
  /** The realtime app's address, `ws://` or `wss://`. */
  readonly url: string;
  /**
   * A new connection ticket each time: one opens one connection. A rejection is
   * retried like a lost connection.
   */
  fetchTicket(): Promise<string>;
  /** Something changed: read it again. */
  onUpdate(update: RealtimeUpdate): void;
  /**
   * Connected after an interruption (a lost connection or a failed attempt), so
   * updates may have been missed: read everything again. Follows
   * `onConnectionChange(true)`. Not called when the first attempt succeeds.
   */
  onReconnected(): void;
  /** Starts out disconnected; called only when that changes. */
  onConnectionChange(connected: boolean): void;
  /** Default: the browser's. */
  readonly WebSocket?: typeof WebSocket;
}

export interface RealtimeClient {
  /**
   * Closes the socket for good. No callback runs afterwards, not even
   * `onConnectionChange(false)`.
   */
  stop(): void;
}

/** What a page takes, so that its tests can hand it a fake. */
export type StartRealtimeClient = (
  options: RealtimeClientOptions,
) => RealtimeClient;

// The two close codes that change what happens next. After any other, and so
// after a refused ticket, the client retries with a new one.
const ORIGIN_REFUSED: typeof CLOSE_CODES.originRefused = 4007;
const LIFETIME_ENDED: typeof CLOSE_CODES.lifetimeEnded = 4008;

const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 30_000;

/** Doubles with each failure; jittered so that pages do not return together. */
function retryDelay(failures: number): number {
  const full = Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** failures);
  return full / 2 + Math.random() * (full / 2);
}

export const startRealtimeClient: StartRealtimeClient = (options) => {
  const Socket = options.WebSocket ?? WebSocket;
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let connected = false;
  let interrupted = false;
  // In a row, since the last `ready`.
  let failures = 0;

  function report(now: boolean): void {
    if (stopped || connected === now) return;
    connected = now;
    options.onConnectionChange(now);
  }

  function lost(closeCode?: number): void {
    if (stopped) return;
    // Only a socket that had joined can have lived its life: any other is
    // delayed, so that a refusal never becomes a tight loop.
    const atOnce = connected && closeCode === LIFETIME_ENDED;
    interrupted = true;
    report(false);
    if (closeCode === ORIGIN_REFUSED || stopped) return;
    timer = setTimeout(
      () => void connect(),
      atOnce ? 0 : retryDelay(failures++),
    );
  }

  function receive(data: unknown): void {
    if (stopped) return;
    const message = JSON.parse(String(data)) as ServerMessage;
    if (message.type === 'ready') {
      failures = 0;
      report(true);
      // `stopped`: the page may have stopped the client while being told.
      if (interrupted && !stopped) options.onReconnected();
    } else if (message.type === 'update') {
      options.onUpdate({ kind: message.kind, id: message.id });
    }
  }

  async function connect(): Promise<void> {
    let ticket: string;
    let opened: WebSocket;
    try {
      ticket = await options.fetchTicket();
      if (stopped) return;
      opened = new Socket(options.url);
    } catch {
      lost();
      return;
    }
    socket = opened;
    opened.onopen = () => {
      const auth: AuthMessage = { type: 'auth', ticket };
      opened.send(JSON.stringify(auth));
    };
    opened.onmessage = (event) => receive(event.data);
    // A close follows every error.
    opened.onerror = () => {};
    opened.onclose = (event) => lost(event.code);
  }

  void connect();
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    },
  };
};

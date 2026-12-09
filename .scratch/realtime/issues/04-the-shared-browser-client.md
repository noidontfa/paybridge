# 04: The shared browser client

**Status:** done

**Blocked by:** 03 (The realtime app accepts ticketed sockets and fans out updates)

Spec: [../spec.md](../spec.md) · [ADR 0017](../../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md)

**What to build:** The `/client` entry point of `@paybridge/realtime`, which both Console and Checkout will use.
- A page gives the client a function that fetches a fresh ticket.
- The client connects, authenticates with its first message, and keeps reconnecting with jittered exponential backoff, fetching a fresh ticket each time.
- It tells the page when a Realtime Update arrived (kind and id), when it reconnected (so the page reads everything again), and whether it is connected (so the page can choose its polling interval).
- It uses only the browser's `WebSocket`.

- [x] The client sends the ticket as its first message and never puts it in the URL.
- [x] After any disconnect it reconnects with jittered exponential backoff, using a fresh ticket each time.
- [x] After every reconnect it reports "reconnected".
- [x] It reports every Realtime Update with its kind and id.
- [x] It reports its connection state as it changes.
- [x] On a "ticket refused" close it fetches a new ticket and retries. On "origin refused" it stops. On "lifetime ended" it reconnects at once.
- [x] Stopping the client closes the socket and stops all retries.
- [x] It has no runtime dependency beyond the browser's `WebSocket`.
- [x] Tests run the client against the in-process realtime app from ticket 03.

## Comments

The interface, from `@paybridge/realtime/client`:

```ts
type StartRealtimeClient = (options: RealtimeClientOptions) => RealtimeClient;
const startRealtimeClient: StartRealtimeClient;

interface RealtimeClientOptions {
  url: string;                                  // ws:// or wss://
  fetchTicket(): Promise<string>;               // a new ticket on every call
  onUpdate(update: { kind; id }): void;
  onReconnected(): void;                        // read everything again
  onConnectionChange(connected: boolean): void; // choose the polling interval
  WebSocket?: typeof WebSocket;                 // tests only
}
interface RealtimeClient { stop(): void }
```

To fake it (05, 10): take a `StartRealtimeClient` as a parameter or from context, keep the options it was given, and call the callbacks from the test.

```ts
let page!: RealtimeClientOptions;
const stop = vi.fn();
const start: StartRealtimeClient = (options) => ((page = options), { stop });
// page.onConnectionChange(true); page.onUpdate({ kind: 'payment.changed', id }); page.onReconnected();
```

What a consumer must know:

- The client starts disconnected and reports only changes. It is connected on the app's `ready`, not on `open`.
- `onReconnected` is not called when the first attempt succeeds. A change between the page's first read and `ready` is therefore announced by nothing: read once on `onConnectionChange(true)` too if waiting for the next poll is too slow (Checkout's QR wait).
- A first connection that needed retries does call `onReconnected`.
- After `stop()` no callback runs, not even `onConnectionChange(false)`: a page that restarts the client resets its own connected state.
- `fetchTicket` is never cached: returning a ticket already used gets `ticketReused` and one wasted retry. A rejection is retried for ever (up to every 30s), so do not start the client, or stop it, where no ticket can be had (Super Admin on `all`, empty realtime URL).
- Retries wait 1s, doubling to 30s, each jittered down to half; the delay resets once connected. "Lifetime ended" reconnects at once, and still reports disconnected, connected, reconnected. "Origin refused" ends the client without a word to the page, which stays disconnected.
- The browser answers the app's heartbeat pings by itself; the client sends nothing but the ticket.
- Consumers add `@paybridge/realtime` to `dependencies` and `transpilePackages` (and their Dockerfile). The client has no runtime imports.
- Tests are `apps/realtime/test/client.int-spec.ts` (`test:int`, needs Redis).

- `onReconnected` also fires when the first attempt fails (ticket fetch rejected, refused, or closed) and a later one succeeds; only a first attempt that succeeds does not call it. Pinned by a test in `apps/realtime/test/client.int-spec.ts`.

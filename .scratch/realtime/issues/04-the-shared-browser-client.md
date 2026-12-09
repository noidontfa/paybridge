# 04: The shared browser client

**Status:** ready-for-agent

**Blocked by:** 03 (The realtime app accepts ticketed sockets and fans out updates)

Spec: [../spec.md](../spec.md) · [ADR 0017](../../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md)

**What to build:** The `/client` entry point of `@paybridge/realtime`, which both Console and Checkout will use.
- A page gives the client a function that fetches a fresh ticket.
- The client connects, authenticates with its first message, and keeps reconnecting with jittered exponential backoff, fetching a fresh ticket each time.
- It tells the page when a Realtime Update arrived (kind and id), when it reconnected (so the page reads everything again), and whether it is connected (so the page can choose its polling interval).
- It uses only the browser's `WebSocket`.

- [ ] The client sends the ticket as its first message and never puts it in the URL.
- [ ] After any disconnect it reconnects with jittered exponential backoff, using a fresh ticket each time.
- [ ] After every reconnect it reports "reconnected".
- [ ] It reports every Realtime Update with its kind and id.
- [ ] It reports its connection state as it changes.
- [ ] On a "ticket refused" close it fetches a new ticket and retries. On "origin refused" it stops. On "lifetime ended" it reconnects at once.
- [ ] Stopping the client closes the socket and stops all retries.
- [ ] It has no runtime dependency beyond the browser's `WebSocket`.
- [ ] Tests run the client against the in-process realtime app from ticket 03.

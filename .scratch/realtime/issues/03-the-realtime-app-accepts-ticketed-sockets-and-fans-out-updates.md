# 03: The realtime app accepts ticketed sockets and fans out updates

**Status:** ready-for-agent

**Blocked by:** 02 (The API publishes Realtime Updates after commit)

Spec: [../spec.md](../spec.md) · [ADR 0017](../../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md)

**What to build:** A new NestJS app, `@paybridge/realtime` (the app), built on raw `ws`. It runs under `pnpm dev` against the existing Redis.
- **Connect:** a browser from an allowed origin opens a socket and sends `{ type: 'auth', ticket }` as its first message. The app verifies the ticket against the API's JWKS, claims its `jti` once in Redis, and joins the socket to the rooms the ticket names. Rooms never change for that socket.
- **Delivery:** the app delivers every Realtime Update published on the Redis channel to the matching sockets on every instance.
- **No dependencies on the API at connect:** the app holds no business logic and never calls the API or the database, apart from fetching the JWKS.

The Permission filter is ticket 06, and revocation, lifetime and heartbeat are ticket 08.

- [ ] An upgrade from an origin outside the configured allowlist is refused.
- [ ] A socket that sends no auth message within 5 seconds is closed.
- [ ] A ticket is refused, with a distinct close code each, when its signature is bad, `aud` is not `"realtime"`, it has expired, or its `jti` was already used.
- [ ] A Console ticket joins its Organization+Mode room, and a Checkout ticket joins its Payment room.
- [ ] A socket receives Realtime Updates for its own rooms only. A Test Mode socket never receives a Live update, and another Organization's or another Payment's updates never arrive.
- [ ] With two app instances on one Redis, each delivers an update to its own matching sockets.
- [ ] A ticket with an unknown `kid` triggers one JWKS refetch (rate-limited), and a ticket signed with a rotated key is then accepted.
- [ ] A health endpoint reports ready only when the Redis subscription is up and the JWKS is loaded.
- [ ] Refused connections are logged with their reason, and tickets are never logged.
- [ ] Black-box tests boot the app in-process against real Redis, connect real WebSocket clients, and cover every criterion above.

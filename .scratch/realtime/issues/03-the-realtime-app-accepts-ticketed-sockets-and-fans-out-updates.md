# 03: The realtime app accepts ticketed sockets and fans out updates

**Status:** done

**Blocked by:** 02 (The API publishes Realtime Updates after commit)

Spec: [../spec.md](../spec.md) · [ADR 0017](../../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md)

**What to build:** A new NestJS app, `@paybridge/realtime` (the app), built on raw `ws`. It runs under `pnpm dev` against the existing Redis.
- **Connect:** a browser from an allowed origin opens a socket and sends `{ type: 'auth', ticket }` as its first message. The app verifies the ticket against the API's JWKS, claims its `jti` once in Redis, and joins the socket to the rooms the ticket names. Rooms never change for that socket.
- **Delivery:** the app delivers every Realtime Update published on the Redis channel to the matching sockets on every instance.
- **No dependencies on the API at connect:** the app holds no business logic and never calls the API or the database, apart from fetching the JWKS.

The Permission filter is ticket 06, and revocation, lifetime and heartbeat are ticket 08.

- [x] An upgrade from an origin outside the configured allowlist is refused.
- [x] A socket that sends no auth message within 5 seconds is closed.
- [x] A ticket is refused, with a distinct close code each, when its signature is bad, `aud` is not `"realtime"`, it has expired, or its `jti` was already used.
- [x] A Console ticket joins its Organization+Mode room, and a Checkout ticket joins its Payment room.
- [x] A socket receives Realtime Updates for its own rooms only. A Test Mode socket never receives a Live update, and another Organization's or another Payment's updates never arrive.
- [x] With two app instances on one Redis, each delivers an update to its own matching sockets.
- [x] A ticket with an unknown `kid` triggers one JWKS refetch (rate-limited), and a ticket signed with a rotated key is then accepted.
- [x] A health endpoint reports ready only when the Redis subscription is up and the JWKS is loaded.
- [x] Refused connections are logged with their reason, and tickets are never logged.
- [x] Black-box tests boot the app in-process against real Redis, connect real WebSocket clients, and cover every criterion above.

## Comments

- The app is `apps/realtime` (`@paybridge/realtime-server`), port 9996. Env: `REDIS_URL`, `API_JWKS_URL`, `ALLOWED_ORIGINS`, `PORT`, `REALTIME_CHANNEL` (`.env.example`). Health is `GET /health`: 200 or 503.
- Origin refusal: a refused HTTP upgrade gives a browser no close code, so the upgrade completes and the socket is closed at once with `originRefused`. Nothing it sends is read. A missing `Origin` is refused too.
- Added to the contract: `ServerMessage`, which is `{type:'ready'}` once the socket has joined its room, then `{type:'update', kind, id}`. The client should count itself connected (and report "reconnected") on `ready`, not on `open`, or it can miss an update.
- Close codes: anything that is not a ticket of ours (malformed, other issuer, missing claims) is `badSignature`; a ticket that could not be checked (Redis down) is 1011; shutdown is 1001. Reconnect with a fresh ticket after all of these.
- Permission filter (06): `Rooms.deliver` gets the message with its `permission` but delivers to the whole room; the verified claims are in `RealtimeGateway.authenticate`, to be kept per socket. Revocation (08): `ChannelSubscription.receive` ignores `revocation` messages.
- Tests are `test:int` (they need Redis), not `test`.
- **For tests of 04:** `@paybridge/realtime-server/testing` boots the app in-process: `startTestRealtime()` gives `url`, `publish()`, `close()` and `signer` (`consoleTicket`, `checkoutTicket`, `sign`, `rotate`). `startTestSigner()` plus the `signer`, `channel` and `port` options start a second instance or restart one where it was. Node's own `WebSocket` sends no `Origin`, so give the client `webSocketFrom()` as its `WebSocket`.
- `packages/realtime` cannot depend on the app (turbo rejects the cycle). Put the client's tests in `apps/realtime/test/`, importing `@paybridge/realtime/client`. This app's tsconfig has no DOM lib; add it if the client needs it.
- For 11: no Dockerfile yet. The runtime image needs `packages/realtime` as source, as the API's does. Run with `NODE_ENV=production` for JSON logs.

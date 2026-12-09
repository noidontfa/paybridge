# Realtime Updates are lossy hints, published through Redis and sent on raw `ws`

Open Console and Checkout pages learn that something changed from a separate NestJS app, `apps/realtime`, instead of polling every few seconds. The app holds no business logic and never calls the API. The API publishes each Realtime Update with a plain Redis `PUBLISH` once the transaction that made the change has committed. It is not written to the outbox, and a failed publish is logged, never retried, and never fails the request. Every realtime instance receives it and delivers it to its own sockets. A Realtime Update carries only `{kind, id}`, is delivered at most once, and the page reads the data again over HTTP, so PostgreSQL stays the source of truth (ADR 0002) and a lost update costs only a refetch. The socket is push-only: everything a client does still goes over HTTP.

We use raw `ws` (`@nestjs/platform-ws`), not Socket.IO. Push-only hints leave Socket.IO's acknowledgements, namespaces and long-polling fallback unused, and the fallback would need sticky sessions at the load balancer. Rooms, a heartbeat and the cross-instance fan-out are small pieces kept in the app. Reconnection with jittered backoff, and refetching after every reconnect, live in one shared client, `packages/realtime` (`/client`), next to the contract that names the update kinds, rooms and Redis channel (`/contract`). Pages need no client dependency beyond that.

## Considered Options

- **Socket.IO with the Redis adapter and emitter** (rejected): rooms and reconnection come built in, but most of what it adds goes unused, it needs sticky sessions unless restricted to WebSocket, and it adds a client dependency to the Checkout window.
- **Guaranteed delivery with stored, replayable updates** (rejected): it would make Redis or a new table a second source of truth for what a page shows. Refetching on reconnect gives the same result.
- **API calls the realtime app over internal HTTP** (rejected): the API would have to know where the realtime instances are and how many there are.
- **Publish from the outbox relay** (rejected): the outbox holds only Payment Events, which are also what Webhooks deliver to Organizations. Review closings, Webhook delivery results and attempt changes would need new outbox kinds that Webhook delivery must learn to ignore, all for a message that is allowed to be lost.

## Consequences

- Pages keep polling as a safety net: about every 30 seconds while the socket is connected, and Checkout falls back to its 2-second polling while the socket is down.
- Updates raised inside a transaction are held until it commits and dropped if it rolls back, so a page never hears about a change that did not happen. A Realtime Update must never be published from inside an open transaction.
- A Realtime Update lost to a failed publish or a crash right after commit is accepted: the warning in the logs is the only trace, and the polling safety net shows the change within about 30 seconds.
- Every instance receives every update. Sharding by room can wait until thousands of sockets are no longer enough.

# 02: The API publishes Realtime Updates after commit

**Status:** done

**Blocked by:** None (can start immediately)

Spec: [../spec.md](../spec.md) · [ADR 0017](../../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md)

**What to build:** Every time Core records a Payment or PaymentTransaction transition, a *Payment changed* Realtime Update is published to Redis, but only after the transaction commits.
- The new shared package `@paybridge/realtime` gets its `/contract` entry point: the channel name, the room names (Organization+Mode and Payment), the Realtime Update kinds (Payment changed, Review opened/closed, Webhook delivery finished), the envelope (room, kind, id, required Permission), the revocation message, the ticket claims and the close codes. It holds types and constants only, so the API can import it.
- Work inside a transaction can raise Realtime Updates. They are published after commit and discarded on rollback. Writes outside a transaction publish right after the write succeeds.
- Publishing sits behind a port. It is best-effort: a failure is logged at warning level with the kind and id, is never retried, and never fails or slows the request or the job.
- Payment Events, the outbox and Webhooks to Organizations are unchanged.

- [x] `@paybridge/realtime/contract` exists and the API imports it without pulling in browser or server code.
- [x] A Payment status transition publishes *Payment changed* with the Payment's id to its Organization+Mode room (requiring `payments:view`) and to its Payment room.
- [x] A PaymentTransaction transition, including a new attempt, publishes the same.
- [x] Nothing is published when the transaction rolls back.
- [x] Nothing is published from inside an open transaction.
- [x] When publishing to Redis fails, the request or job still succeeds and a warning is logged.
- [x] The outbox and Webhook deliveries are unaffected (existing tests stay green).
- [x] Integration tests observe all of the above by subscribing to the Redis channel.

## Comments

Notes for the tickets that build on this one:

- The package is `@paybridge/realtime` (only `/contract` so far; ticket 04 adds `/client`). The realtime app is `@paybridge/realtime-server`.
- Channel: `DEFAULT_REALTIME_CHANNEL`, replaced by the `REALTIME_CHANNEL` env variable. The realtime app must read the same variable.
- Each channel message carries `type` (`update` or `revocation`) and, for an update, one room. *Payment changed* is two messages: Organization+Mode room (with `permission`) and Payment room (without). One transaction publishes each update once.
- Ticket claims: `iss`, `aud`, `jti`, `iat`, `exp`, `org`, `mode`, plus `sub`, `role`, `permissions` (Console) or `payment` (Checkout). `payment` tells the two apart.
- Review opened and closed share one kind, `review.changed`.
- A refused upgrade gives a browser no close code, so for the client to see `originRefused` the realtime app has to accept the socket and close it at once.
- Raising: Core work uses `repos.realtime.raise(...)`. The webhooks and identity runners are not wired yet (tickets 07 and 08): use `publishAfterCommit` / `publishAtOnce` from `src/common/realtime/` and import `RealtimeModule`.
- A publish that Redis does not answer is given up after 2 seconds.


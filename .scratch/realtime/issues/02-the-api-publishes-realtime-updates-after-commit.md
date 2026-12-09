# 02: The API publishes Realtime Updates after commit

**Status:** ready-for-agent

**Blocked by:** None (can start immediately)

Spec: [../spec.md](../spec.md) · [ADR 0017](../../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md)

**What to build:** Every time Core records a Payment or PaymentTransaction transition, a *Payment changed* Realtime Update is published to Redis, but only after the transaction commits.
- The new shared package `@paybridge/realtime` gets its `/contract` entry point: the channel name, the room names (Organization+Mode and Payment), the Realtime Update kinds (Payment changed, Review opened/closed, Webhook delivery finished), the envelope (room, kind, id, required Permission), the revocation message, the ticket claims and the close codes. It holds types and constants only, so the API can import it.
- Work inside a transaction can raise Realtime Updates. They are published after commit and discarded on rollback. Writes outside a transaction publish right after the write succeeds.
- Publishing sits behind a port. It is best-effort: a failure is logged at warning level with the kind and id, is never retried, and never fails or slows the request or the job.
- Payment Events, the outbox and Webhooks to Organizations are unchanged.

- [ ] `@paybridge/realtime/contract` exists and the API imports it without pulling in browser or server code.
- [ ] A Payment status transition publishes *Payment changed* with the Payment's id to its Organization+Mode room (requiring `payments:view`) and to its Payment room.
- [ ] A PaymentTransaction transition, including a new attempt, publishes the same.
- [ ] Nothing is published when the transaction rolls back.
- [ ] Nothing is published from inside an open transaction.
- [ ] When publishing to Redis fails, the request or job still succeeds and a warning is logged.
- [ ] The outbox and Webhook deliveries are unaffected (existing tests stay green).
- [ ] Integration tests observe all of the above by subscribing to the Redis channel.

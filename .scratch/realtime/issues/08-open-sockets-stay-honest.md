# 08: Open sockets stay honest

**Status:** ready-for-agent

**Blocked by:** 05 (Console: Payments update live)

Spec: [../spec.md](../spec.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md)

**What to build:** A ticket is checked only at connect, so open sockets need other limits.
- **Revocation:** when an Organization Admin deactivates a User or changes their Role, the User changes their password, or a Super Admin suspends an Organization, the affected Console sockets close at once. Whenever `identity` revokes refresh tokens, it also publishes a revocation message for that User or Organization, best-effort and after commit. The realtime app closes every matching socket.
- **Lifetime:** every socket ends after at most 1 hour, and the client reconnects with a fresh ticket.
- **Heartbeat:** the server detects and terminates dead sockets.

- [ ] Deactivating a User, changing their Role or changing their password publishes a revocation for that User. Suspending an Organization publishes one for the Organization.
- [ ] The realtime app closes every socket of a revoked User, or every socket of a revoked Organization, on every instance.
- [ ] A User whose Role changed reconnects with a new ticket carrying only their new Permissions.
- [ ] A suspended Organization's Users cannot reconnect, because the ticket endpoint refuses them.
- [ ] Every socket is closed with the "lifetime ended" code after at most 1 hour, and the client reconnects with a fresh ticket without the page noticing.
- [ ] The server pings about every 30 seconds and terminates sockets that missed a pong.
- [ ] Revocation and lifetime closures are logged.
- [ ] Tests cover revocation publishing at the API's integration seam, plus revocation, lifetime (injected clock) and heartbeat (short intervals) as black-box socket tests.

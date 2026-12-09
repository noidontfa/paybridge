# 08: Open sockets stay honest

**Status:** done

**Blocked by:** 05 (Console: Payments update live)

Spec: [../spec.md](../spec.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md)

**What to build:** A ticket is checked only at connect, so open sockets need other limits.
- **Revocation:** when an Organization Admin deactivates a User or changes their Role, the User changes their password, or a Super Admin suspends an Organization, the affected Console sockets close at once. Whenever `identity` revokes refresh tokens, it also publishes a revocation message for that User or Organization, best-effort and after commit. The realtime app closes every matching socket.
- **Lifetime:** every socket ends after at most 1 hour, and the client reconnects with a fresh ticket.
- **Heartbeat:** the server detects and terminates dead sockets.

- [x] Deactivating a User, changing their Role or changing their password publishes a revocation for that User. Suspending an Organization publishes one for the Organization.
- [x] The realtime app closes every socket of a revoked User, or every socket of a revoked Organization, on every instance.
- [x] A User whose Role changed reconnects with a new ticket carrying only their new Permissions.
- [x] A suspended Organization's Users cannot reconnect, because the ticket endpoint refuses them.
- [x] Every socket is closed with the "lifetime ended" code after at most 1 hour, and the client reconnects with a fresh ticket without the page noticing.
- [x] The server pings about every 30 seconds and terminates sockets that missed a pong.
- [x] Revocation and lifetime closures are logged.
- [x] Tests cover revocation publishing at the API's integration seam, plus revocation, lifetime (injected clock) and heartbeat (short intervals) as black-box socket tests.

## Comments

- Revocations are published by `ManageUsers` (Role change to a different Role, deactivate), `ManageSuperAdmins.deactivate`, `ChangePassword`, `CompletePasswordReset` and `SetOrganizationSuspension.suspend`, each after its transaction resolves (a refusal publishes nothing; reactivation and an unchanged Role publish nothing). Sign-out and refresh-token reuse are not in the list and publish nothing. The `create-super-admin` CLI recovery runs outside the app and publishes nothing: the lifetime cap covers it.
- A User's own password change closes their own sockets too; the page reconnects.
- **Suspension and deactivation are not refused by the ticket endpoint at once.** It does no database lookup (ticket 05), so a suspended Organization's User, or a deactivated one, can still get a ticket until their access token ends (at most 5 minutes); then the endpoint answers 401, refresh is refused, and sign-in is refused. `apps/api/test/realtime/revoked-sessions.int-spec.ts` tests exactly that window. In that window a reconnecting socket can briefly come back after the revocation closed it; it ends with the access token at the latest.
- A Role change: refresh tokens are revoked, so the User signs in again; the new access token, and the ticket made from it, carry the new Role and its Permissions.
- An Organization revocation closes the Console sockets of that Organization's Users. It deliberately leaves alone a Super Admin viewing it (their ticket names the Organization they view, but they are not its User) and the Customers' Checkout sockets.
- Realtime app: `sockets/open-sockets.ts` (`OpenSockets`) keeps a socket's owner from its ticket's claims, the lifetime timer, and the heartbeat. Close code for a revocation is `revoked` (4009), for the lifetime `lifetimeEnded` (4008); both are logged (`Revoked: ...`, `Lifetime ended`), never with a ticket. Config `socketLifetimeMs` (default 1 hour) and `pingIntervalMs` (default 30 s) are test knobs, not environment variables.
- The heartbeat pings every socket from the moment it passes the origin check, also before it has sent its ticket; one that missed a pong by the next tick is terminated.
- Lifetime is tested with a short `socketLifetimeMs`, not an injected clock: a clock would only be read at the next ping, which could end a socket up to one interval after the hour.
- For 06 (Permission filter): `OpenSockets.accept(socket, claims)` is also called with the verified claims in `RealtimeGateway.authenticate`; keep per-socket Permissions beside it if useful.
- Revocation race: `OpenSockets` remembers revocations for about 70 s (a ticket lives 60 s). A socket whose ticket is accepted is closed with `revoked` if a matching revocation arrived at or after the ticket's `iat`, so a revocation that lands while the ticket is being verified, or after the ticket was issued, no longer leaves the socket open. `iat` is in whole seconds, so a revocation in the same second as a later-issued ticket also closes it (the page reconnects with a fresh ticket). Revocation publishes are built by `revokeUser` / `revokeOrganization` (`apps/api/src/common/realtime/revocations.ts`).

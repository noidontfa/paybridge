# 01: Login tokens and connection tickets are kept apart

**Status:** done

**Blocked by:** None (can start immediately)

Spec: [../spec.md](../spec.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md) · [ADR 0008](../../../docs/adr/0008-short-lived-jwt-with-db-checked-sensitive-writes.md)

**What to build:** `identity` can sign the two kinds of connection ticket the realtime app will accept, and a ticket can never be used to call the API. Login tokens gain `aud: "api"`. The API refuses any token whose `aud` is present and is not `"api"`, and still accepts login tokens issued before this change, which have no `aud`. Tickets use the same ES256 key and JWKS as login tokens, with `aud: "realtime"`, a unique `jti`, and a 60-second expiry:
- **Console ticket:** User, Role, Organization, Mode, Permissions.
- **Checkout ticket:** Payment, Organization, Mode.

No endpoint hands out tickets yet. Tickets 05 and 10 add those.

- [x] Login tokens are signed with `aud: "api"`.
- [x] The API refuses a bearer token whose `aud` is `"realtime"` or any value other than `"api"`.
- [x] The API still accepts a valid login token without `aud`, and one with `aud: "api"`.
- [x] `identity` signs Console and Checkout tickets with the claims above, `aud: "realtime"`, a unique `jti` and `exp` 60 seconds after `iat`, verifiable with the published JWKS.
- [x] Integration tests cover: a Console ticket presented to the API is refused, a pre-change token without `aud` is accepted, and each ticket's claims are exactly those listed.

## Comments

- Signer: `ConnectionTicketSigner`, exported from `identity/port` (and by `IdentityModule`). It is the same instance as `AccessTokenService`, so one key and one JWKS.
- Claim names on the wire. Both: `iss`, `aud`, `jti`, `iat`, `exp`, `org`, `mode` (`LIVE`/`TEST`). Console adds `sub` (User), `role`, `permissions`; Checkout adds `payment`. There is no `kind` claim: a Checkout ticket is the one with `payment`.
- The claim types are in `identity/domain/services/connection-ticket-signer.ts` for now. Align them with `@paybridge/realtime/contract` (ticket 02) after merge.

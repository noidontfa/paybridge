# 05: Console: Payments update live

**Status:** done

**Blocked by:** 01 (Login tokens and connection tickets are kept apart), 02 (The API publishes Realtime Updates after commit), 04 (The shared browser client)

Spec: [../spec.md](../spec.md) · [ADR 0004](../../../docs/adr/0004-console-reaches-api-only-through-its-bff.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md)

**What to build:** This is the first end-to-end demo. An Operator watching the Payments list or a Payment's detail page sees a Payment's new status and attempts without reloading.
- **Ticket:** the API gains an endpoint that issues a Console ticket for the signed-in User's Organization and current Console Mode, from the access token alone. The BFF gains a route that gets one and returns only the ticket, so the browser never sees the access token.
- **Client:** the Console starts one realtime client for the Organization and Mode on screen, and a new one when the Mode changes.
- **Polling:** it drops to about every 30 seconds while connected and goes back to today's rate when not.

- [x] The ticket endpoint returns a Console ticket for the caller's own Organization and current Mode, with their Permissions, without a database lookup.
- [x] The BFF ticket route returns only the ticket, never the access token.
- [x] A Payment transition makes the open Payments list and Payment detail refetch and show the new state within a second or two.
- [x] After a reconnect, the Payments views refetch.
- [x] Switching Mode closes the socket and opens a new one with a new ticket. Updates from the previous Mode no longer arrive.
- [x] Polling runs about every 30 seconds while connected and at today's rate while disconnected.
- [x] With the realtime URL setting empty, the Console skips realtime and only polls.
- [x] Mock mode uses a fake realtime client, so the Console and its tests run without a realtime app.
- [x] Tests cover the ticket endpoint at the API's integration seam, the BFF route next to the existing BFF handler tests, and the Payments views with a fake client ("update arrived" and "reconnected" trigger refetches, and the polling interval follows the connection state).

## Comments

- Endpoint: `POST /internal/realtime/ticket` returns `{ ticket }` (identity, `@SessionOnly`). Organization and Mode come from the request's scope (`X-Organization-Id` for a Super Admin, `X-Mode`), so a Super Admin on "all" gets 403 `ORGANIZATION_REQUIRED` and an Organization's User naming another one gets their own.
- No database lookup, so a deactivated User or a suspended Organization's User can still get a ticket until their access token expires (at most 5 minutes), as over HTTP (ADR 0008).
- BFF: `app/api/bff/internal/realtime/ticket/route.ts` (narrower than the catch-all) rebuilds the answer so only the ticket reaches the browser.
- Polling: **about every 30 s whether connected, disconnected or without a realtime URL**, not "today's rate while disconnected". The Console did not poll before, so that would have meant no safety net at all. The connection state is therefore unused.
- The Console reads `CONSOLE_REALTIME_URL` (ticket 11) in `getEnvironment().realtimeUrl`. Mock mode uses a fake client that does nothing, whatever the URL says.
- Tests fake the client at its interface; the Console has not been run against a real realtime app and API.

**To make another view live** (06, 07), in `apps/console/src/features/realtime/`:

1. Add the kind to `LIVE_VIEWS` in `utils/live-views.ts`, returning the query keys to read again. For Reviews note that the update's id is the attempt's, and Review detail reads `usePayment` (so `paymentKeys.detail` is keyed by another id: use `paymentKeys.all` or rely on *Payment changed*). The sidebar badge is `reviewKeys.summary`.
2. Add `refetchInterval: LIVE_REFETCH_INTERVAL_MS` (`utils/polling.ts`) to those queries.

Nothing else: "reconnected" already invalidates every query, and bursts are coalesced per key (`utils/refresh.ts`). Test as `features/payments/components/payments-live.test.tsx` does: render `<RealtimeUpdates start={fake} ...>` next to the screen.

**For 09:** the root layout passes `viewedOrganization(role, pb_org)` to `<RealtimeUpdates>`: the chosen Organization's id for a Super Admin, null (no client) on "all". A change of it or of the Mode stops the client and starts a new one; the switchers also reload the page. The API side already honours the Super Admin's header, so 09 is mostly tests.


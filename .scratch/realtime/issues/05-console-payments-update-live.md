# 05: Console: Payments update live

**Status:** ready-for-agent

**Blocked by:** 01 (Login tokens and connection tickets are kept apart), 02 (The API publishes Realtime Updates after commit), 04 (The shared browser client)

Spec: [../spec.md](../spec.md) · [ADR 0004](../../../docs/adr/0004-console-reaches-api-only-through-its-bff.md) · [ADR 0018](../../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md)

**What to build:** This is the first end-to-end demo. An Operator watching the Payments list or a Payment's detail page sees a Payment's new status and attempts without reloading.
- **Ticket:** the API gains an endpoint that issues a Console ticket for the signed-in User's Organization and current Console Mode, from the access token alone. The BFF gains a route that gets one and returns only the ticket, so the browser never sees the access token.
- **Client:** the Console starts one realtime client for the Organization and Mode on screen, and a new one when the Mode changes.
- **Polling:** it drops to about every 30 seconds while connected and goes back to today's rate when not.

- [ ] The ticket endpoint returns a Console ticket for the caller's own Organization and current Mode, with their Permissions, without a database lookup.
- [ ] The BFF ticket route returns only the ticket, never the access token.
- [ ] A Payment transition makes the open Payments list and Payment detail refetch and show the new state within a second or two.
- [ ] After a reconnect, the Payments views refetch.
- [ ] Switching Mode closes the socket and opens a new one with a new ticket. Updates from the previous Mode no longer arrive.
- [ ] Polling runs about every 30 seconds while connected and at today's rate while disconnected.
- [ ] With the realtime URL setting empty, the Console skips realtime and only polls.
- [ ] Mock mode uses a fake realtime client, so the Console and its tests run without a realtime app.
- [ ] Tests cover the ticket endpoint at the API's integration seam, the BFF route next to the existing BFF handler tests, and the Payments views with a fake client ("update arrived" and "reconnected" trigger refetches, and the polling interval follows the connection state).

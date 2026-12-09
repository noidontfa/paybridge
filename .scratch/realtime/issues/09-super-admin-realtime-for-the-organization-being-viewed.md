# 09: Super Admin: realtime for the Organization being viewed

**Status:** done

**Blocked by:** 05 (Console: Payments update live)

Spec: [../spec.md](../spec.md)

**What to build:** A Super Admin viewing an Organization in the Console gets the same live pages as that Organization's Operators. Switching to another Organization stops the previous Organization's updates. The ticket endpoint takes the Organization being viewed from a Super Admin. An Organization's User can only ever get a ticket for their own Organization. The Console opens a new socket when a Super Admin switches Organization.

- [x] A Super Admin gets a Console ticket for the Organization and Mode they are viewing.
- [x] An Organization's User asking for another Organization's ticket is refused.
- [x] Switching Organization closes the socket and opens a new one with a new ticket. Updates from the previous Organization no longer arrive.
- [x] Tests cover the ticket endpoint for both Roles at the API's integration seam, and the Organization switch with a fake client.

## Comments

- Almost all of it already came with ticket 05: the ticket endpoint takes the Organization from `X-Organization-Id` (the BFF forwards the `pb_org` cookie), and the layout hands the Console's realtime client the viewed Organization (`viewedOrganization`), so a switch (cookie plus reload) gives a new socket and ticket. This ticket adds tests only: a Super Admin's ticket per Organization and Mode, an Organization's User naming another Organization, and the switch Organization A, Organization B, all with a fake client.
- An Organization's User naming another Organization is not answered with a refusal: the header is ignored and the ticket is for their own Organization, so they cannot get another's. This is how the API treats the header everywhere.

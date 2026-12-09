# 09: Super Admin: realtime for the Organization being viewed

**Status:** ready-for-agent

**Blocked by:** 05 (Console: Payments update live)

Spec: [../spec.md](../spec.md)

**What to build:** A Super Admin viewing an Organization in the Console gets the same live pages as that Organization's Operators. Switching to another Organization stops the previous Organization's updates. The ticket endpoint takes the Organization being viewed from a Super Admin. An Organization's User can only ever get a ticket for their own Organization. The Console opens a new socket when a Super Admin switches Organization.

- [ ] A Super Admin gets a Console ticket for the Organization and Mode they are viewing.
- [ ] An Organization's User asking for another Organization's ticket is refused.
- [ ] Switching Organization closes the socket and opens a new one with a new ticket. Updates from the previous Organization no longer arrive.
- [ ] Tests cover the ticket endpoint for both Roles at the API's integration seam, and the Organization switch with a fake client.

# 06: Console: Reviews update live, with the Permission filter

**Status:** ready-for-agent

**Blocked by:** 05 (Console: Payments update live)

Spec: [../spec.md](../spec.md)

**What to build:** An Operator sees a new Review appear as soon as Core opens it. A Review leaves the open list, and its detail page shows it resolved, as soon as it closes, whether by automatic re-query or by a colleague's resolution.
- The API raises *Review opened/closed* when a Review opens and when it closes.
- The realtime app starts filtering by Permission: an update published to an Organization+Mode room with a required Permission reaches only sockets whose ticket holds that Permission. Payments and Reviews need `payments:view`.

- [ ] Opening a Review publishes *Review opened/closed* with the Review's id to its Organization+Mode room, requiring `payments:view`, after commit.
- [ ] Closing a Review by automatic re-query, or by an Operator's or Super Admin's resolution, publishes the same.
- [ ] The realtime app delivers an update that requires a Permission only to sockets whose ticket holds it, and updates without a required Permission to every socket in the room.
- [ ] The Reviews list and Review detail refetch on these updates and on reconnect.
- [ ] A Review being resolved by someone else shows as resolved on an Operator's open detail page without a reload.
- [ ] Tests cover the API publishing (Redis subscription, nothing on rollback), the Permission filter (black-box socket tests with tickets with and without the Permission), and the Reviews views with a fake client.

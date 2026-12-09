# 06: Console: Reviews update live, with the Permission filter

**Status:** done

**Blocked by:** 05 (Console: Payments update live)

Spec: [../spec.md](../spec.md)

**What to build:** An Operator sees a new Review appear as soon as Core opens it. A Review leaves the open list, and its detail page shows it resolved, as soon as it closes, whether by automatic re-query or by a colleague's resolution.
- The API raises *Review opened/closed* when a Review opens and when it closes.
- The realtime app starts filtering by Permission: an update published to an Organization+Mode room with a required Permission reaches only sockets whose ticket holds that Permission. Payments and Reviews need `payments:view`.

- [x] Opening a Review publishes *Review opened/closed* with the Review's id to its Organization+Mode room, requiring `payments:view`, after commit.
- [x] Closing a Review by automatic re-query, or by an Operator's or Super Admin's resolution, publishes the same.
- [x] The realtime app delivers an update that requires a Permission only to sockets whose ticket holds it, and updates without a required Permission to every socket in the room.
- [x] The Reviews list and Review detail refetch on these updates and on reconnect.
- [x] A Review being resolved by someone else shows as resolved on an Operator's open detail page without a reload.
- [x] Tests cover the API publishing (Redis subscription, nothing on rollback), the Permission filter (black-box socket tests with tickets with and without the Permission), and the Reviews views with a fake client.

## Comments

- *Review opened/closed* is `review.changed` (id = the attempt id), raised by `raiseReviewChanged` inside `recordAttemptTransition` on any move into or out of `REQUIRES_REVIEW`: one site covers opening, automatic re-query and operator or Super Admin resolution. A note-only resolution raises nothing. It goes to the Organization+Mode room with `payments:view`; the same commit also raises *Payment changed*.
- Permission filter: `Rooms.join` keeps the ticket's permissions per socket and `deliver` skips sockets lacking the update's `permission`. Checkout sockets hold none, so a permissioned update never reaches a Customer; an update without `permission` reaches the whole room. The test helper `update()` in `apps/realtime/test/support/socket.ts` now leaves `permission` off for Payment rooms, as the API does.
- Console: `review.changed` reads `reviewKeys.all` (list and sidebar badge) and `paymentKeys.all` (Review detail reads the Payment, keyed by another id). The Reviews list and summary poll about every 30 s like Payments. A Review resolved elsewhere shows as "Opened ... ago" and the resolution form disappears.
- For 07: raise with `permission: 'webhook-deliveries:view'`; the filter needs nothing more.

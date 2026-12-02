# 08: Agent reads Payments, Refunds, Reviews and Webhook deliveries

**What to build:** An agent reads Test Mode Payments, Refunds, Reviews and Webhook deliveries, so it can check a test result. It cannot change any of them. See the [spec](../spec.md) (Permission list, Out of Scope).

**Blocked by:** 03 (Agent key authentication and access rules)

**Status:** ready-for-agent

- [ ] Read-only access to Payments, Refunds, Reviews and Webhook deliveries in Test Mode, within the key's Organization. (Met for Payments, Reviews and Webhook deliveries. Not for Refunds: the code has no Refund read, see Comments.)
- [x] These reads use the existing view Permissions. No new Permission is added for them.
- [x] An agent cannot resolve a Review or create a Refund. Both attempts are refused.
- [x] Confirm the exact Refund response against the code (spec open item 3). Record the result in the ticket.
- [x] Integration test: Live rows and rows of another Organization are never returned.

## Comments

- Refunds (spec open item 3, stories 55 and 56): **the code has no Refund read.** There is only the `core_refunds` table, the `Refund` entity and its statuses: no repository, use case, route, Payment-detail field or Console screen, so there is no Refund response to copy. The spec's assumption that the Console shows Refunds inside a Payment's detail is wrong. No Refund feature was built (story 55 is not met). What an agent does see is each attempt's and Review's `refundRequired` flag. No agent route creates or changes a Refund, so those requests get the catch-all's 403.
- Routes: `GET /api/agent/payments` and `/:id`, `GET /api/agent/reviews` (`payments:view`), `GET /api/agent/webhook-deliveries` and `/:id` (`webhook-deliveries:view`). They reuse the Console's use cases, query filters and paging. The Console's Review counts (`/reviews/summary`) have no agent route.
- The Payments list, Reviews list and Webhook delivery views are the Console's. The Payment detail is narrower: an agent gets no NextAction (client secrets, a Gateway Connection's publishable key, signed redirect URLs), no Provider Reference, and no actor or free-text reason on status changes (a reason can repeat a gateway's error message). Payment Event payloads are included, as Webhook Endpoints receive them.
- Webhook delivery reads carry the endpoint's id and URL, never its signing secret. Resend and test send stay refused.

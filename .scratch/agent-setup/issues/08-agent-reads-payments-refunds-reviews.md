# 08: Agent reads Payments, Refunds, Reviews and Webhook deliveries

**What to build:** An agent reads Test Mode Payments, Refunds, Reviews and Webhook deliveries, so it can check a test result. It cannot change any of them. See the [spec](../spec.md) (Permission list, Out of Scope).

**Blocked by:** 03 (Agent key authentication and access rules)

**Status:** ready-for-agent

- [ ] Read-only access to Payments, Refunds, Reviews and Webhook deliveries in Test Mode, within the key's Organization.
- [ ] These reads use the existing view Permissions. No new Permission is added for them.
- [ ] An agent cannot resolve a Review or create a Refund. Both attempts are refused.
- [ ] Confirm the exact Refund response against the code (spec open item 3). Record the result in the ticket.
- [ ] Integration test: Live rows and rows of another Organization are never returned.

# 05: Agent creates a Test Pricing Table

**What to build:** An agent creates, updates and deletes a Test Pricing Table made of one to three Test Pricing Plans, with one plan marked as recommended. See the [spec](../spec.md) (Agent-facing surface).

**Blocked by:** 04 (Agent creates and updates a Test Pricing Plan)

**Status:** ready-for-agent

- [ ] Create, update and delete a Test Pricing Table with one to three Test Pricing Plans and at most one recommended plan.
- [ ] A table that includes a Live Pricing Plan is refused.
- [ ] Each change records the agent in the audit columns.
- [ ] Integration test: an agent cannot add a Live Pricing Plan to a Test Pricing Table.

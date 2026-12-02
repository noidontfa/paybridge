# 04: Agent creates and updates a Test Pricing Plan

**What to build:** An agent creates, updates and archives a Test Pricing Plan. Each change records the agent as the actor. See the [spec](../spec.md) (Agent-facing surface, Audit).

**Blocked by:** 01 (Widen the audit Actor), 03 (Agent key authentication and access rules)

**Status:** ready-for-agent

- [ ] Create, update and archive a Test Pricing Plan with a name, description, features and Amount.
- [ ] A Pricing Plan that has Payments is archived, not deleted.
- [ ] Each change records the agent key's label and its creator in the audit columns.
- [ ] Live operations are refused.
- [ ] Integration test: an agent cannot change a Live Pricing Plan of the same Organization.

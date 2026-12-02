# 07: Agent creates a Test Webhook Endpoint

**What to build:** An agent creates a Test Webhook Endpoint and receives its signing secret once, so it can write the verification code for the developer's app. See the [spec](../spec.md) (Agent-facing surface) and [ADR 0008](../../../docs/adr/0008-short-lived-jwt-with-db-checked-sensitive-writes.md).

**Blocked by:** 03 (Agent key authentication and access rules)

**Status:** ready-for-agent

- [ ] Create, list and delete a Test Webhook Endpoint with a URL and the Payment Event kinds it wants.
- [ ] The signing secret is returned once, in the create response. Later list and read calls never return it.
- [ ] The endpoint receives only Test Mode Webhooks.
- [ ] Each change records the agent in the audit columns.

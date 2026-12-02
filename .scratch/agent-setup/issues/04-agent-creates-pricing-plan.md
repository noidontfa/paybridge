# 04: Agent creates and updates a Test Pricing Plan

**What to build:** An agent creates, updates and archives a Test Pricing Plan. Each change records the agent as the actor. See the [spec](../spec.md) (Agent-facing surface, Audit).

**Blocked by:** 01 (Widen the audit Actor), 03 (Agent key authentication and access rules)

**Status:** ready-for-agent

- [x] Create, update and archive a Test Pricing Plan with a name, description, features and Amount.
- [x] A Pricing Plan that has Payments is archived, not deleted.
- [x] Each change records the agent key's label and its creator in the audit columns.
- [x] Live operations are refused.
- [x] Integration test: an agent cannot change a Live Pricing Plan of the same Organization.

## Comments

- Agent operations, all `pricing:manage`, beside the existing `GET /api/agent/pricing-plans`: `POST /api/agent/pricing-plans` (201), `POST /api/agent/pricing-plans/:id` (200) and `POST /api/agent/pricing-plans/:id/archive` (200, with the Pricing Tables that still show it). Paths, body schema, views and error codes are the Console's; each calls `ManagePricingPlans`.
- The body takes every field the Console takes (also `allowedGatewayIds`, `successUrl`, `cancelUrl`, `expiryMinutes`). Update replaces every field, as in the Console: a field left out takes its default, even one a User set. Ticket 10's update tool description must say so (read the plan from the list, send it back whole).
- No agent route deletes or restores a Pricing Plan or reads a single one (the spec lists none): delete, restore and Copy to Live answer the catch-all 403. A Live (or foreign) Pricing Plan id answers 404 `PRICING_PLAN_NOT_FOUND`.
- Pricing Plans are VND only. Tests: `test/checkout/agent-pricing-plans.int-spec.ts`.

# 05: Agent creates a Test Pricing Table

**What to build:** An agent creates, updates and deletes a Test Pricing Table made of one to three Test Pricing Plans, with one plan marked as recommended. See the [spec](../spec.md) (Agent-facing surface).

**Blocked by:** 04 (Agent creates and updates a Test Pricing Plan)

**Status:** ready-for-agent

- [x] Create, update and delete a Test Pricing Table with one to three Test Pricing Plans and at most one recommended plan.
- [x] A table that includes a Live Pricing Plan is refused.
- [x] Each change records the agent in the audit columns.
- [x] Integration test: an agent cannot add a Live Pricing Plan to a Test Pricing Table.

## Comments

- Agent operations beside the Pricing Plan ones: `GET /api/agent/pricing-tables` (`pricing:view`, `{ items }`), `POST /api/agent/pricing-tables` (201), `POST /api/agent/pricing-tables/:id` (200) and `DELETE /api/agent/pricing-tables/:id` (200, `{ deleted: true }`), the last three `pricing:manage`. Paths, body schema, view and error codes are the Console's; each calls `ManagePricingTables`. `pricingTableView` is exported for reuse.
- Update replaces every field (`recommendedPlanId` left out means none recommended). Ticket 10's update tool description must say so (read the table from the list, send it back whole).
- No agent route reads a single Pricing Table or copies one to Live (the spec lists neither): Copy to Live answers the catch-all 403. A Live or foreign Pricing Table id answers 404 `PRICING_TABLE_NOT_FOUND`; a Live or foreign Pricing Plan in a table answers 404 `PRICING_PLAN_NOT_FOUND`.
- Audit: create and update record the Agent key and its creator. Delete is a hard delete, in the Console too, so no row is left to record the agent in; no new audit log was built.
- Tests: `test/checkout/agent-pricing-tables.int-spec.ts`.

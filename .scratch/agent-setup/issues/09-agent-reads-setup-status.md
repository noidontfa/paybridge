# 09: Agent reads the setup status

**What to build:** An agent reads a checklist of what is set up and what is missing, including the Test Gateway Connection status. See the [spec](../spec.md) (Permission list, Permission for gateway status).

**Blocked by:** 05 (Agent creates a Test Pricing Table), 06 (Agent creates a Test Publishable Key and gets the snippet), 07 (Agent creates a Test Webhook Endpoint)

**Status:** ready-for-agent

- [x] Returns a checklist: which steps are done, which are missing, and what the developer should do next.
- [x] Includes the read-only Test Gateway Connection status.
- [x] Adds one new read-only Permission for Agent keys only. Its name is chosen here and recorded in the fixed list (spec open item 1).
- [x] Integration test: the checklist matches the stored data, and the new Permission grants no other access.

## Comments

- Operation: `GET /api/agent/setup-status`, guarded by the new Permission. It answers `{ mode: 'TEST', complete, testGateway: { gatewayId: 'test', status }, steps, next, onlyInConsole }`; `status` is `ENABLED`, `DISABLED` or `NOT_CONNECTED`, and nothing else of any Gateway Connection is returned.
- `steps` (in order): `TEST_GATEWAY`, `PRICING_PLAN`, `PRICING_TABLE`, `PUBLISHABLE_KEY`, `WEBHOOK_ENDPOINT`, each `{ step, title, done, needsPersonInConsole, nextAction }`. `next` is the first step not done, or advice to get the snippet and pay a test Payment. `onlyInConsole` (spec stories 36, 37) always lists `GATEWAY_CONNECTION`, `GO_LIVE`, `API_KEYS`, `RESOLVE_REVIEW`.
- Done means: an enabled Test Gateway Connection; an active Pricing Plan; a Pricing Table with at least one card Embedded Checkout would let a Customer buy (judged by `ShowPricingTable`); an unrevoked Publishable Key; an enabled Webhook Endpoint. Whether the snippet was pasted, or a test Payment paid, is not a step.
- Permission (spec open item 1): `test-gateway:view`, in `PERMISSIONS` and `AGENT_KEY_PERMISSIONS`, held by no Role (Super Admin included). No new ADR: ADR 0013 already names read-only Test Gateway status in the fixed list.
- The checklist spans all four modules and owns no table, so it is a new `src/setup-status/` module that reads them through ports only (new `checkout/port/` and `webhooks/port/`, `payment-core/port/test-gateway-status.ts`, `ListPublishableKeys` from identity's port), with its own lint override.
- Console: the Permission's description on the Agent key form and the mock list, a sentence on the Roles docs page, and the Quickstart's agent section ("Let it check what is set up").
- Ticket 10: one read-only tool for `GET /api/agent/setup-status`, no arguments.
- Tests: `test/setup-status/agent-setup-status.int-spec.ts`.


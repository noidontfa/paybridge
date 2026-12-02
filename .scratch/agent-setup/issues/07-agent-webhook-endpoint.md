# 07: Agent creates a Test Webhook Endpoint

**What to build:** An agent creates a Test Webhook Endpoint and receives its signing secret once, so it can write the verification code for the developer's app. See the [spec](../spec.md) (Agent-facing surface) and [ADR 0008](../../../docs/adr/0008-short-lived-jwt-with-db-checked-sensitive-writes.md).

**Blocked by:** 03 (Agent key authentication and access rules)

**Status:** ready-for-agent

- [x] Create, list and delete a Test Webhook Endpoint with a URL and the Payment Event kinds it wants.
- [x] The signing secret is returned once, in the create response. Later list and read calls never return it.
- [x] The endpoint receives only Test Mode Webhooks.
- [x] Each change records the agent in the audit columns.

## Comments

- Routes (`webhooks/infrastructure/http/agent-webhook-endpoints.controller.ts`), all under `webhook-endpoints:manage`: `POST /api/agent/webhook-endpoints` `{ url, eventKinds }` (201, the Console's view plus `secret`), `GET` (`{ items }` as the Console's list, `failing` included), `DELETE :id` (204, soft delete). The body schema, view, list and error rules are the Console controller's; the use case is unchanged.
- There is no read of one endpoint. Reading one, changing, enabling, disabling, rolling the secret, listing secret rolls and sending a test event have no agent route, so the catch-all answers 403.
- A Live or foreign endpoint id answers 404 `WEBHOOK_ENDPOINT_NOT_FOUND`.
- `failing` comes from the existing `ReadWebhookDeliveries.failingEndpoints`; the agent's reads of Webhook deliveries themselves are ticket 08.
- Tests: `test/webhooks/agent-webhook-endpoints.int-spec.ts`, including a delivery to a local receiver: the agent's endpoint gets only the Test Payment Event, signed with the returned secret.

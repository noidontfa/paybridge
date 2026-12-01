# 02: The seed registers the sample shop's Webhook Endpoint

**What to build:** `pnpm db:seed` creates a second Test Webhook Endpoint for the primary Organization at `http://localhost:5175/webhooks`, so the sample shop receives Webhooks with no Console setup. See the [spec](../spec.md) (PayBridge: seed).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `SEED_SHOP_WEBHOOK_ENDPOINT` (url `http://localhost:5175/webhooks`, fixed `whsec_pb_…` secret) is exported from `apps/api/seed/seed.ts` next to `SEED_WEBHOOK_ENDPOINT`.
- [ ] The seed upserts it like `seedWebhookEndpoint` does: Test Mode, all `PAYMENT_EVENT_KINDS`, enabled, sealed secret, stable id, reset on re-run.
- [ ] The existing `:9998` endpoint is unchanged; both endpoints receive every event.
- [ ] `seed/main.ts` prints the new endpoint and its secret, mentioning the sample shop.
- [ ] The seed integration test (`apps/api/test/seed/seed.int-spec.ts`) asserts the endpoint exists with that URL, Mode and event kinds, and that re-seeding keeps one row.
- [ ] Check other places that count seeded Webhook Endpoints or deliveries (e.g. `seed/checkout-activity.ts`, Console e2e) and keep them passing.

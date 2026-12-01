# 06: Test Gateway and its simulator page

**What to build:** PayBridge's own Test Gateway, connected for every Organization in Test Mode, whose payments end on a PayBridge page where the tester chooses the outcome, which then arrives as a real signed Callback. See the [spec](../spec.md) (Test Gateway) and [ADR 0012](../../../docs/adr/0012-gateway-connections-per-mode-and-a-built-in-test-gateway.md).

**Blocked by:** 05

**Status:** done

- [x] A Test Gateway plugin (gateway id `test`), separate from the scripted fake plugin, supporting Test Mode only and registered in every environment including production.
- [x] Every new Organization gets an enabled Test Gateway Connection with a PayBridge-generated secret; a migration creates one for every existing Organization. It can be disabled like any Gateway Connection.
- [x] `initiate` returns a redirect NextAction to a simulator page in `apps/checkout` showing the Amount and buttons: paid, declined, left pending, paid a different Amount, paid late.
- [x] Choosing an outcome records it and makes PayBridge send a signed Callback to that Gateway Connection's callback URL through the normal intake; "paid late" after the attempt closed produces a Late Success, and "paid a different Amount" an amount-mismatch Review.
- [x] `query` answers from the recorded outcome; Refunds through the Test Gateway succeed.
- [x] A contract test like the Stripe and fake plugins, and an end-to-end test from Embedded Checkout through the simulator page to a Webhook (`apps/checkout/e2e/test-gateway.spec.ts`; the API integration test `test/payment-core/test-gateway.int-spec.ts` covers each outcome).

## Notes for later tickets

- Settling: `SettleTestGatewayAttempt.execute({ attemptKey, outcome, amount? }, scope?)` in `apps/api/src/payment-core/application/use-cases/test-gateway.ts` (exported by `PaymentCoreModule`); `ProvisionTestGateway` is in `provision-test-gateway.ts` beside it. Outcomes `PAID | DECLINED | PENDING | PAID_DIFFERENT_AMOUNT | PAID_LATE`; `PAID_LATE` only on a closed attempt, the rest only on an open one (`TEST_OUTCOME_NOT_ALLOWED`, 409). Pass the Test API Key's scope (07) to find only that Organization's attempts. `ShowTestGatewayAttempt` is the read. Public routes: `GET /api/test-gateway/attempts/:attemptKey`, `POST .../outcome`.
- The plugin records the outcome through the `TestGatewayLedger` port and returns a signed Callback. Payment Core owns the ledger (`core_test_gateway_attempts`, scoped by Organization and Mode, repository `infrastructure/prisma/test-gateway-attempt.repository.ts`); the plugin never touches a Core table. Core settles any attempt whose plugin is a `SettleableGateway` (`capabilities.supportsSettle`); Core feeds it to `WebhookIntake.receive({ connectionId })` in process, so it lands in the webhook inbox like any Callback.
- Secrets: `GatewayPluginFactory.generateCredentials` (new) lets PayBridge generate a connection's credentials; `ManageGatewayConnections.create` seals them and refuses any supplied ones. The migration inserts credential-less Test connections; `ProvisionTestGateway` seals their secrets at boot. New Organizations are provisioned through Identity's `OrganizationProvisioner` port.
- Simulator URL: the first `CHECKOUT_APP_ORIGINS` entry (`http://localhost:3200` outside production). No new env var.
- Seed (09): seeded Organizations are created after the migration, so they need `ProvisionTestGateway.forOrganization` (or an equivalent insert plus `sealMissingSecrets`).
- The PaymentGateway port still has no Refund operation; `TestGatewayPlugin.refund` always succeeds and is what a future port method will call.

## Comments

- Review follow-up (2026-12-01): Refunds through the Test Gateway are not reachable yet. `TestGatewayPlugin.refund` always succeeds, but PayBridge has no Refund write path (the `PaymentGateway` port has no Refund operation and nothing writes `core_refunds`), so no Refund can reach it until that path exists. The checkbox above is met at the plugin only.

# 06: Agent creates a Test Publishable Key and gets the snippet

**What to build:** An agent creates a Test Publishable Key for a site's origins and returns the Embedded Checkout snippet for a Test Pricing Table. See the [spec](../spec.md) (Agent-facing surface) and [ADR 0009](../../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md).

**Blocked by:** 03 (Agent key authentication and access rules), 05 (Agent creates a Test Pricing Table)

**Status:** ready-for-agent

- [x] Create, list and revoke a Test Publishable Key with allowed origins.
- [x] `localhost` and `127.0.0.1` origins on any port are accepted for a Test key. A key with no origins is refused.
- [x] Returns the Embedded Checkout snippet for a Test Pricing Table and a Test Publishable Key, and states that it is a Test snippet.
- [x] Integration test: the snippet's key starts a Test Payment through the checkout endpoints.

## Comments

- Publishable Keys, all `publishable-keys:manage`: `POST /api/agent/publishable-keys` `{ label, allowedOrigins }` (201), `GET` (`{ items }`) and `POST /api/agent/publishable-keys/:id/revoke` (200, `{ revoked: true }`). Body schema, view, error codes and use cases are the Console's. Editing allowed origins has no agent route (the catch-all answers 403). The origin rules were already what the ticket asks.
- Snippet: `GET /api/agent/pricing-tables/:id/snippet?publishableKeyId=<uuid>` (`publishable-keys:manage`) answers `{ mode: 'TEST', notice, snippet, pricingTableId, publishableKeyId, allowedOrigins }`. `snippet` is the Console's script tag under an HTML comment saying it is a Test snippet (spec story 31); the Console's own snippet is unchanged. A Live or foreign table or key answers 404 (`PRICING_TABLE_NOT_FOUND`, `PUBLISHABLE_KEY_NOT_FOUND`), a revoked key 409 `PUBLISHABLE_KEY_REVOKED`.
- The script tag is built by `buildSnippet` in `@paybridge/checkout-snippet`, now used by the Console and the API (new API dependency; `apps/api/Dockerfile` copies the package in its manifests, build and runtime stages). The compiled API was booted locally; the Docker image was not built.
- The script's address is the API's first `CHECKOUT_APP_ORIGINS` (default `http://localhost:3200` outside production). The Console reads its own `NEXT_PUBLIC_PAYBRIDGE_CHECKOUT_URL`, so a deployment must set both to the same app. In production without `CHECKOUT_APP_ORIGINS` the route answers 503 `CHECKOUT_APP_NOT_CONFIGURED` (a new code: there was none for this).
- Identity's port now exports `IdentityModule`, `GetActivePublishableKey` and `PUBLISHABLE_KEY_ERROR_RULES`; Checkout imports the module for the snippet.
- Quickstart ("Let an AI agent set it up") now lists what an agent can do after tickets 04 to 08, with steps to build the checkout and check the test Payment. Refund reads are not mentioned (none exist) and gateway status is left to ticket 09.
- Tests: `test/identity/agent-publishable-keys.int-spec.ts`, `test/checkout/agent-checkout-snippet.int-spec.ts`.

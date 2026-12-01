Status: ready-for-agent

# Spec: Sample Shop

Source: grilling session on 2026-12-01. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md); no new terms. Builds on the [Embedded Checkout spec](../embedded-checkout/spec.md), the [Test Mode spec](../test-mode/spec.md), [ADR 0009](../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md) and [ADR 0012](../../docs/adr/0012-gateway-connections-per-mode-and-a-built-in-test-gateway.md). No new ADR: every decision here is cheap to reverse.

## Problem Statement

A developer integrating the Embedded Checkout has nothing to run and copy:

- **No ready host page.** The checkout README says only "serve a page containing the snippet on `localhost:5173`". The only existing host page is the e2e fixture in `apps/checkout/e2e/host-server.ts`, which is deliberately hostile (red Comic Sans) and not meant to be read.
- **No example of the server side.** The rule "never unlock from browser callbacks, grant on the signed `payment.succeeded` Webhook" is stated in the README but never shown working. The seeded Webhook Endpoint points at `pnpm webhooks:receive`, a debug printer, not a shop.
- **The success URL cannot tell which Payment it is about.** The `/return` page forwards to the success or cancel URL exactly as given, so a shop's result page has no Payment id to look up.

## Solution

A small sample shop, `apps/sample-shop`, that runs locally in Test Mode against the seed and shows the whole flow a person clicks through:

shop page (the pasted snippet, a Pricing Table) → pick a Pricing Plan → checkout → pay in the Test Gateway simulator → PayBridge `/return` page → the shop's own `/result` page.

The result page shows what the shop's **server** knows: the Payment's status read with an API Key, every Webhook received for that Payment as it arrives, and "Plan unlocked" only once a verified `payment.succeeded` Webhook arrived.

It is a reference integration in two clearly separate parts: (1) the snippet, copy-pasteable on its own, and (2) a few server routes that receive Webhooks and read the Payment.

Two small PayBridge changes make it work: the `/return` page adds `paymentId` to the URLs it forwards to, and the seed registers a Webhook Endpoint for the shop.

## User Stories

1. As a developer, I want to run `pnpm db:seed` and `pnpm dev` and open a working shop, so that I can see the Embedded Checkout end to end without writing anything.
2. As a developer, I want the shop page to contain nothing but the pasted snippet, so that I can see exactly what I paste into my own page.
3. As a developer, I want to pick a Pricing Plan, pay "paid" in the Test Gateway simulator and land on the shop's result page, so that I see the Customer's whole journey.
4. As a developer, I want the result page to show the Payment's status as the shop's server read it with its API Key, labelled as the source of truth, so that I learn not to trust the browser.
5. As a developer, I want the result page to list every Webhook received for the Payment, with its kind, event id, time, whether its signature verified and whether it was a duplicate, updating by itself, so that I see what my server will receive and when.
6. As a developer, I want "Plan unlocked for demo-user-1" to appear only after a verified `payment.succeeded` Webhook, so that I see where access should be granted.
7. As a developer, I want a declined, pending or expired payment to land on the same result page and show its real status with nothing unlocked, so that I see the unhappy paths too.
8. As a developer, I want the shop's README to split the integration into "1. paste the snippet" and "2. handle Webhooks on your server", with the Console steps to create the keys and the Webhook Endpoint for a real shop, so that I can repeat it in my own system.
9. As an integrator of any shop, I want the `/return` page to add `paymentId` to my success and cancel URLs, so that my result page knows which Payment to look up.

## Implementation Decisions

### PayBridge: `paymentId` on forwarded URLs

- When the `/return` page forwards (`forwardTarget` in `apps/checkout/src/return/return-context.ts`), it adds a `paymentId` query parameter to the target, keeping the target's existing query parameters. This applies to the snippet's URLs, the Pricing Plan's URLs and the host page fallback alike.
- The id is not proof of anything; the checkout README says the receiving server must read the Payment with its API Key.

### PayBridge: seed

- The seed adds a second Test Webhook Endpoint for the primary Organization: `http://localhost:5175/webhooks`, all event kinds, enabled, with its own fixed signing secret (`SEED_SHOP_WEBHOOK_ENDPOINT`, exported like `SEED_WEBHOOK_ENDPOINT`). The existing `:9998` endpoint stays for `pnpm webhooks:receive`; both receive every event.
- `seed/main.ts` prints the new endpoint and its secret.

### Sample shop app

- New workspace package `@paybridge/sample-shop` at `apps/sample-shop`. TypeScript on plain `node:http`, no framework, server-rendered HTML. Runs on `http://localhost:5175` (5173 and 5174 belong to the checkout e2e tests). Its `dev` script runs under the root `pnpm dev` (turbo).
- **Configuration** from environment variables, each defaulting to the seed's values (imported from the API's seed constants or duplicated with a comment, whichever the workspace lint allows): `PORT`, `PAYBRIDGE_API_URL`, `CHECKOUT_URL`, `PUBLISHABLE_KEY`, `PRICING_TABLE_ID`, `API_KEY`, `WEBHOOK_SECRET`. A `.env.example` documents them. Test Mode only: it refuses to start with a Live key (`pb_live_` / `pb_pk_live_`).
- **Pretend shopper:** one fixed user, `demo-user-1`, shown as "Signed in as demo-user-1" and passed as `data-customer-ref`. No sign-in.
- **Routes:**
  - `GET /`: the shop page. The snippet with `data-key`, `data-table`, `data-customer-ref`, `data-success-url` and `data-cancel-url` both set to `http://localhost:5175/result`, and `data-on-success` / `data-on-cancel` handlers that navigate to `/result?paymentId=…` (for gateways that do not redirect, such as QR and Stripe). The snippet sits in a clearly marked block.
  - `POST /webhooks`: verifies `paybridge-signature` (HMAC-SHA256 of `<t>.<raw body>`, five-minute tolerance, as `apps/api/cli/webhook-receiver.ts` does) over the raw body. Bad signature: records the attempt as unverified (no event content trusted) and answers 400. Good: records the event keyed by event id (a repeat is marked duplicate and changes nothing else), answers 200. A verified `payment.succeeded` unlocks the Payment's Pricing Plan for its Customer Reference, once.
  - `GET /result?paymentId=…`: the result page. Missing or unknown `paymentId` shows a plain message.
  - `GET /api/result?paymentId=…`: JSON the result page polls about every 2 s until the Payment's status is final. It reads the Payment from the payments API (`GET /api/payments/:id`) with the API Key and returns it with the Webhooks recorded for that Payment and the unlock, if any.
- **Result page shows:** the Payment's status and Amount from the API, labelled as the source of truth; the list of Webhooks for this Payment (kind, event id, received time, signature verified, duplicate); "Plan unlocked for demo-user-1" only after a verified `payment.succeeded`. One page serves every outcome; there is no `payment.failed` kind, so a declined attempt shows the Payment still open with nothing unlocked.
- **Storage:** in memory; lost on restart. The README says so and that a real shop stores Webhooks and grants durably.
- The API key never reaches the browser; only the server routes use it.

## Testing Decisions

- Test behaviour from the outside: Playwright through real pages, unit tests on pure functions.
- `apps/checkout`: a unit test that `forwardTarget` (or the URL it builds) adds `paymentId` and keeps existing query parameters, for the snippet, Pricing Plan and host page targets.
- Seed: the existing seed integration test asserts the shop's Webhook Endpoint exists with the expected URL and event kinds.
- `apps/sample-shop` unit tests: signature verification (valid, wrong secret, stale timestamp, missing header) and duplicate detection by event id; unlock happens once and only on a verified `payment.succeeded`.
- `apps/sample-shop` Playwright, reusing the checkout e2e approach (real API on its own database, migrated and seeded; Redis from docker compose; built checkout app): 
  - paid: shop → Pricing Plan → Test Gateway "paid" → `/result` shows succeeded, a verified `payment.succeeded` Webhook, and "Plan unlocked for demo-user-1";
  - declined: same flow with "declined" → `/result` shows no unlock and no `payment.succeeded`.
- The e2e runs need the API to deliver Webhooks to the shop, so the e2e API's Webhook worker must run and the shop must listen on the seeded endpoint's port.

## Out of Scope

- Live Mode, real gateways' sandboxes and production deployment of the shop.
- A Console "try your Pricing Table" page.
- Real sign-in, durable storage, receipts or emails.
- Server-Sent Events or WebSockets; polling is enough.
- Any change to the Webhook format, signing or event kinds.

## Further Notes

- The shop must stay readable as a copy source: short files, comments that explain *why* (never trust the redirect; dedupe by event id; deliveries can arrive in any order and more than once).
- Ordering: a Webhook can arrive before or after the Customer reaches `/result`; the page handles both.

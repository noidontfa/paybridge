# 03: The sample shop app

**What to build:** `apps/sample-shop`, a small reference shop on `http://localhost:5175` that embeds the seed's Pricing Table with the snippet, receives and verifies Webhooks, and shows a result page with the Payment's real status, the Webhooks received for it, and the unlock. See the [spec](../spec.md) (Sample shop app, Testing Decisions).

**Blocked by:** 01, 02

**Status:** resolved

- [x] New workspace package `@paybridge/sample-shop`: TypeScript on plain `node:http`, no framework; `dev`, `build`, `start`, `test`, `test:e2e` scripts; `dev` runs under the root `pnpm dev`.
- [x] Config from env with seed defaults: `PORT` (5175), `PAYBRIDGE_API_URL`, `CHECKOUT_URL`, `PUBLISHABLE_KEY`, `PRICING_TABLE_ID`, `API_KEY`, `WEBHOOK_SECRET`; `.env.example`. Refuses to start with a Live key.
- [x] `GET /`: "Signed in as demo-user-1" and, in a clearly marked block, only the snippet: `data-key`, `data-table`, `data-customer-ref="demo-user-1"`, `data-success-url` and `data-cancel-url` = `/result` (absolute), plus `onSuccess` / `onCancel` handlers that go to `/result?paymentId=…`.
- [x] `POST /webhooks`: verifies `paybridge-signature` over the raw body (HMAC-SHA256 of `<t>.<body>`, five-minute tolerance). Bad: recorded as unverified, 400. Good: recorded by event id, a repeat marked duplicate, 200. A verified `payment.succeeded` unlocks the Pricing Plan for the Customer Reference, once.
- [x] `GET /result?paymentId=…` and `GET /api/result?paymentId=…`: the page polls the JSON about every 2 s until the status is final. Shows the Payment status and Amount read with the API Key (labelled source of truth), the Webhooks for that Payment (kind, event id, time, verified, duplicate), and "Plan unlocked for demo-user-1" only after a verified `payment.succeeded`. Missing or unknown `paymentId` shows a plain message. The API Key never reaches the browser.
- [x] In-memory storage only.
- [x] Unit tests: signature verification (valid, wrong secret, stale, missing header), duplicate detection, unlock only once and only on verified `payment.succeeded`.
- [x] Playwright e2e (real API on its own database, seeded; Webhook worker running; built checkout app), following `apps/checkout/e2e`: paid → result shows succeeded, verified `payment.succeeded`, unlocked; declined → no unlock, no `payment.succeeded`.
- [x] `apps/sample-shop/README.md`: how to run it after `pnpm db:seed`; "1. paste the snippet" and "2. handle Webhooks on your server"; the Console steps to create the keys and Webhook Endpoint for a real shop; storage is in memory on purpose. Link it from `apps/checkout/README.md` ("Try it").

Note: the seed's Publishable Key now also lists `http://localhost:5175`. A Test key's API calls are accepted from any localhost port, but the checkout page's `frame-ancestors` (and the return page's allowed success URLs) use only the listed origins, so without it the shop could not frame the checkout.

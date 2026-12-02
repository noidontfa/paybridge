# Sample shop (`apps/sample-shop`)

A small reference shop that integrates the Embedded Checkout, in Test Mode, on `http://localhost:5175`. It shows the whole flow a Customer clicks through, and what the shop's server sees:

shop page (the pasted snippet) → pick a Pricing Plan → checkout → pay in the Test Gateway simulator → PayBridge's `/return` page → the shop's `/result` page.

The result page shows the Payment's status as the shop's server read it with its API Key (the source of truth), every Webhook received for the Payment as it arrives, "Plan unlocked for demo-user-1" only once a verified `payment.succeeded` Webhook arrived for it, and any deliveries the shop refused. It checks every 2 seconds and stops after 5 minutes (a declined Payment stays open, `PENDING`); reload to check again. ("Unlock" is this sample's word for granting access, not a PayBridge concept.)

TypeScript on plain `node:http`, no framework, so it reads as a copy source.

## Running it

```bash
pnpm docker:up   # Postgres and Redis
pnpm db:seed     # Test keys, the Pricing Table and the shop's Webhook Endpoint
pnpm dev         # the API (:9999), the checkout app (:3200), this shop (:5175), ...
```

Open `http://localhost:5175`, choose a Pricing Plan, pick **Test Gateway** and choose an outcome on the simulator page. Try "Paid" and "Declined".

If the checkout pops up as an empty frame with a broken-page icon, your database was seeded before the shop existed: run `pnpm db:seed` again and reload. The checkout can only be framed by the Publishable Key's allowed origins (the any-localhost rule for Test keys covers API calls only), and older seeds list only `http://localhost:5173`. Re-seeding adds `:5175` and the shop's Webhook Endpoint; it resets the seed's own rows and is safe to repeat.

Run only the shop with `pnpm --filter @paybridge/sample-shop dev` (the API and checkout app must be running). Configuration is in [`.env.example`](.env.example); every value defaults to the seed's. It refuses to start with a Live key.

## The integration, in two parts

### 1. Paste the snippet

`src/pages.ts`, `shopPage()`: the block between `PayBridge snippet: start` and `end` is all a page needs.

- `data-key`, `data-table`: the Publishable Key and the Pricing Table.
- `data-customer-ref`: your own id for the signed-in user (here the pretend `demo-user-1`). It comes back in the Webhooks, so you know whom to grant.
- `data-success-url`, `data-cancel-url`: where PayBridge's `/return` page sends the Customer after a redirect gateway. It adds `?paymentId=…`.
- `data-on-success`, `data-on-cancel`: for gateways that pay inside the checkout (QR, Stripe), the callbacks move the page to the result page.

Neither the redirect nor the callbacks prove anything: anyone can open `/result?paymentId=…` or call `onPaid()`. They only tell the page which Payment to show.

### 2. Handle Webhooks on your server

- `POST /webhooks` (`src/server.ts`, `src/webhook-inbox.ts`): verifies the `paybridge-signature` header over the raw body (`src/signature.ts`: HMAC-SHA256 of `<t>.<raw body>` with the Webhook Endpoint's signing secret, timestamp within five minutes). A bad signature, or an event whose `mode` is not `test` (every payload carries its Mode; this shop runs on Test keys), is answered 400, listed under "Refused deliveries" and nothing in it is trusted. A good one is recorded by event id: deliveries can repeat and arrive in any order, so a repeat is marked duplicate and changes nothing. A verified `payment.succeeded` grants the Pricing Plan to the Customer Reference, once; a second Payment for the same plan shows the same grant.
- `GET /api/result?paymentId=…` (`src/payments-api.ts`): reads the Payment with the API Key (`GET /api/payments/:id`, `Authorization: Bearer pb_test_…`). The API Key stays on the server.

There is no `payment.failed` kind: a declined attempt leaves the Payment open (`PENDING`), and the Customer may try again.

### For a real shop

In the Console, in Test Mode first:

1. **Settings → API Keys** (`/settings/api-keys`): create an API Key for your server (`API_KEY`).
2. **Settings → Publishable Keys** (`/settings/publishable-keys`): create one with your site's origin as an allowed origin (`PUBLISHABLE_KEY`).
3. **Pricing Plans** and **Pricing Tables**: create your plans and a table (`PRICING_TABLE_ID`); copy its snippet.
4. **Settings → Webhook Endpoints** (`/settings/webhook-endpoints`): add your server's `https://…/webhooks` URL, subscribed to at least `payment.succeeded`, and copy its signing secret (`WEBHOOK_SECRET`).

Storage here is in memory on purpose, to keep the sample short: a restart forgets every Webhook and unlock. A real shop stores received event ids and grants durably, in the same transaction where it can.

## Tests

- `pnpm test`: unit tests of the signature check, the Webhook inbox (duplicates, Mode, unlock once and only on a verified `payment.succeeded`), the routes and the configuration.
- `pnpm --filter @paybridge/checkout build && pnpm test:e2e`: Playwright through the shop, paid (twice) and declined, plus a forged delivery, against the real API (its own database `paybridge_e2e_sample_shop`, migrated and seeded; Redis from docker compose; its Webhook worker delivering to the shop on `:5175`) and the built checkout app. Set `PLAYWRIGHT_CHANNEL=chrome` to use the installed Chrome. Port 5175 must be free.

# PayBridge Checkout (`apps/checkout`)

The public side of the Embedded Checkout: the SDK script an Organization pastes into its pages, and the checkout page that the SDK opens in an iframe. It is a Next.js app of its own, separate from the Console (ADR 0004), holds no state, and calls only the API's public checkout endpoints (`/api/checkout/...`, ADR 0009) and Test Gateway endpoints (ADR 0012).

## Embedding a Pricing Table

```html
<script
  src="https://checkout.paybridge.example/v1/paybridge.js"
  data-key="pb_pk_..."
  data-table="<Pricing Table id>"
  data-customer-ref="user-42"
  data-success-url="https://shop.example.com/thanks"
  data-cancel-url="https://shop.example.com/pricing"
  data-on-success="onPaid"
  data-on-cancel="onCancelled"
  data-on-error="onCheckoutError"
></script>
```

- `data-key` (required): a Publishable Key whose allowed origins include this page's origin.
- `data-table` (required): the Pricing Table to show. The cards are drawn where the script tag is, inside a Shadow DOM, so the page's styles do not change them.
- `data-customer-ref` (optional): your own id for the Customer. It is stored on the Payment and sent in its Webhooks.
- `data-success-url`, `data-cancel-url` (optional): override the Pricing Plan's URLs after a redirect gateway. They must be on one of the Publishable Key's allowed origins, or the return page ignores them.
- `/v1/paybridge.js` always serves the latest 1.x, now 1.1.0. Pin an exact version with `/v1.1.0/paybridge.js`. `/v1.0.0/paybridge.js` keeps serving the 1.0.0 release unchanged, and it sells through today's checkout page.
- The cards and the checkout window are sized in `px` and use the system font: the host page's base font size and styles do not change them, and the script adds no font or style to the page.

### Callbacks and events

`data-on-success`, `data-on-cancel` and `data-on-error` name global functions. Each is called with `{ paymentId }` (`paymentId` is `null` if no Payment was started; errors also carry a `reason`). The same detail is dispatched as the DOM events `paybridge:success`, `paybridge:cancel` and `paybridge:error`, which bubble up to `document`:

```js
document.addEventListener('paybridge:success', (event) => showThankYou(event.detail.paymentId));
```

> **Never unlock a purchase from these callbacks or events.** They run in the Customer's browser, where anyone can call them from the developer console. Use them only to update the page. Grant what was bought when your server receives the signed `payment.succeeded` Webhook for that Payment.

`cancel` fires when the Customer closes the checkout before paying (reopening it resumes the same Payment while it is open) or when the Payment expires or is cancelled.

### When nothing can be sold

The Customer sees only "Payment is not available right now", in the Pricing Table's language (or, when the table itself cannot be read, the page's `<html lang>`: `vi…` for Vietnamese, English otherwise). The reason (`ORIGIN_NOT_ALLOWED`, `INVALID_PUBLISHABLE_KEY`, `PRICING_TABLE_NOT_FOUND`, `PRICING_TABLE_MODE_MISMATCH` (the Publishable Key and the Pricing Table are in different Modes), `PRICING_PLAN_ARCHIVED`, `ORGANIZATION_SUSPENDED`, `NO_GATEWAY_AVAILABLE`, ...) is written to the browser console, prefixed `[PayBridge]`, and passed to `onError`.

## How it fits together

- Next.js serves every address from `src/app/`. The checkout page (`src/app/checkout/page.tsx`, `src/page/`) and the return page (below) are Next.js pages. The Test Gateway page (`/test-gateway/<attemptKey>`, `src/server/test-gateway.ts`) is a route handler writing plain HTML forms that run no script. `src/proxy.ts` refuses every method but `GET` and `HEAD` (the Test Gateway also takes `POST`), and unknown addresses, trailing slashes included, answer `Not found`.
- Pages Next.js renders use the design system shared with the Console (`@paybridge/ui`, Tailwind 4 through `postcss.config.mjs`) and the Lexend font, downloaded at build time and served by this app (`src/app/layout.tsx`). `PageShell` (`src/components/page-shell.tsx`) gives a page the Pricing Table's language, light or dark theme and main colour, which takes the place of the theme's primary colour (with white text on it).
- Such a page is rendered per request, and `src/proxy.ts` gives it its policy (`src/server/policies.ts`) with a nonce made for that request (`src/server/nonce-page.ts`), so that Next.js's inline scripts run; `script-src` never gets `'unsafe-inline'` (`next dev` also needs `'unsafe-eval'` and a socket back to the app, added only there).
- The SDK (`src/sdk/`) is built with Preact and plain CSS in Shadow DOMs, not with the pages' React and Tailwind (ADR 0016). The price cards are `@paybridge/price-card`, which the Console's Pricing Table preview draws too; it imports only React's JSX runtime, for which `build.ts` puts in Preact's compatibility layer (`src/sdk/tsconfig.json` does the same for the types). The shared tokens, with the theme's type scale, large radius and focus indicator, reach the Shadow DOM as a string with `rem` turned into `px` (`packages/price-card/src/styles.generated.ts`; after changing `tokens.css`, `theme.css` or `price-card.css`, run `pnpm --filter @paybridge/price-card styles`, or that package's test fails).
- The SDK is bundled on its own by esbuild (`build.ts`) into `dist/public/`, outside Next.js. It is served at `/v<major>/paybridge.js` and `/v<version>/paybridge.js` (`package.json`'s version), wrapped with the deployment's settings.
- Earlier releases are kept as built files in `frozen/` and served at their exact version, wrapped the same way (`src/server/sdk.ts`). Never rebuild or edit them. When releasing a new version, first copy the outgoing `dist/public/paybridge.js`, built from the released code, to `frozen/paybridge-<version>.js` and list the version in `src/server/bundles.ts`. The message protocol with the checkout page must stay compatible with every one of them.
- The Test Gateway page has the design system's look and the Lexend font, and follows the device's light or dark setting, all without script. Being a route handler, it does not use the shared React components: it puts their classes, or look-alike ones, on plain HTML. `build.ts` compiles its stylesheet with Tailwind (`src/test-gateway/`), turning the theme's `.dark` values into a `prefers-color-scheme: dark` rule, and writes it with the font files (from `@fontsource-variable/lexend`) to `dist/public/test-gateway/`, served at `/assets/test-gateway/`. Its policy keeps `script-src 'none'` and allows styles and fonts from the app's own origin.
- Files that Next.js compiles (`src/app/`, `src/components/`, `src/page/`, `src/realtime/`, `src/return/`, `src/server/`, `src/proxy.ts`, `src/instrumentation.ts`, and what they import from `src/shared/`) import each other without an extension: Turbopack does not resolve `./x.js` to `./x.ts`.
- The SDK reads the Pricing Table from the API with the Publishable Key; the API checks the page's `Origin`.
- The checkout page runs at `/checkout?key=...&hostOrigin=...` in an iframe. Before serving it, the app asks the API (`GET /api/checkout/frame`) which origins may frame it and sends them as `Content-Security-Policy: frame-ancestors`; a refused key or host page gets `'none'`.
- The SDK and the page talk only through `postMessage`, each accepting messages only from the other's window and origin (`src/shared/messages.ts`).
- From the iframe, API calls carry the checkout app's origin and `X-PayBridge-Host-Origin`; the API accepts them only from `CHECKOUT_APP_ORIGINS` and checks the host origin against the key.
- The checkout session token lives in the iframe's `localStorage`, so reopening resumes the same open Payment. Without storage, every opening starts a new Payment.
- What the page does (the steps, polling, the messages to the SDK) is `src/page/checkout-flow.ts`; `src/page/checkout-page.tsx` draws what it reports, with the shared components. NextAction views are in `src/page/next-actions.tsx`: QR codes are drawn there; redirects take the whole tab to the gateway (then the return page, below); the client SDK kind mounts Stripe's Payment Element (`src/page/stripe.ts`, Stripe.js loaded from js.stripe.com, which the page's CSP allows), in the Pricing Table's theme and main colour.
- While the Payment is open, the checkout page and the return page hear of a change from the realtime app (`@paybridge/realtime/client`, ADR 0017) and read the Payment again at once (`src/realtime/payment-watch.ts`). Every answer with a Payment carries a single-use connection ticket for it (`realtimeTicket`, ADR 0018), so the client reads the Payment again for each new connection. An update says nothing but that something changed and may be lost, so polling stays: every 30 seconds while connected, every 2 seconds while not, which is also all there is without `PAYBRIDGE_REALTIME_URL`. The realtime app's origin is added to both pages' `connect-src`. Nothing of this is in the SDK or on the host page.
- `data-ask-email` makes the checkout page ask for an email (`src/page/email.ts`, the API's rule) before it starts the Payment; it is sent as the Customer Reference's email.

## Running it

```bash
pnpm --filter @paybridge/checkout dev     # http://localhost:3200, API at http://localhost:9999
pnpm --filter @paybridge/checkout build && pnpm --filter @paybridge/checkout start
```

`build` bundles the SDK and the Test Gateway page's stylesheet into `dist/public/` and then runs `next build`; `start` is `next start` and needs both. `dev` rebuilds those bundles on change and runs `next dev` beside them.

Environment: `PORT` (3200), `HOST` (0.0.0.0), `CHECKOUT_PUBLIC_URL` (how browsers reach this app), `PAYBRIDGE_API_URL` (how browsers reach the API), `PAYBRIDGE_INTERNAL_API_URL` (how this server reaches it). `PAYBRIDGE_REALTIME_URL` is the realtime app's WebSocket URL as browsers reach it (`ws://` or `wss://`; empty or unset: no realtime, only polling; `.env.development` sets `ws://localhost:9996` for `dev`), and `CHECKOUT_PUBLIC_URL`'s origin must be in the realtime app's `ALLOWED_ORIGINS`. They are read when the server starts, never at build time, so one build runs in any environment; the app does not start if one of the URLs is not a URL. The API must list `CHECKOUT_PUBLIC_URL` in `CHECKOUT_APP_ORIGINS` (it allows `http://localhost:3200` outside production by default).

Try it after `pnpm db:seed`: open the [sample shop](../sample-shop/README.md) on `http://localhost:5175` (`pnpm dev` starts it), a reference integration with the snippet and a server that receives Webhooks. Or serve a page containing the snippet above with the seed's Test Publishable Key (`pb_pk_test_seed_…`) and Pricing Table (both printed by the seed) on `http://localhost:5173`. Everything the seed creates is in Test Mode. A Test key's API calls pass the API's Origin check from any `http://localhost` or `http://127.0.0.1` port, but framing the checkout page (`frame-ancestors`) and the return page's forward to a snippet URL or host page use only the key's configured allowed origins: that is why the seed key lists `http://localhost:5173` and `http://localhost:5175`. Serve your page on one of those. Pay with the Test Gateway: it sends you to this app's simulator page (`/test-gateway/<attemptKey>`), where you choose how the attempt ends. The seed also connects the `fake-qr` gateway (development only), which pays by QR: send a signed fake callback for the attempt key in the QR payload to `/api/webhooks/fake-qr/<connectionId>` (its Test Mode Gateway Connection).

## Tests

- `pnpm test`: unit tests (message protocol, session token, return context, email rule, Stripe handling, and when the two pages read their Payment again, with the realtime client faked) and the HTTP tests (`src/server/server.test.ts`), which run `pnpm start` against a stand-in API and check the app's addresses, headers and framing rules. They need the built app: run `pnpm build` first (the root `pnpm test`, through Turborepo, does).
- `pnpm build && pnpm test:e2e`: Playwright against the real API (its own database `paybridge_e2e_checkout`, migrated and seeded; Redis from docker compose), the built app, and plain HTML host pages on `http://localhost:5173` (allowed) and `http://shop.localhost:5174` (not allowed: the API's Origin check lets a Test key through from any `localhost` or `127.0.0.1` port, but not from other hosts, and the checkout may be framed only by the key's allowed origins). Set `PLAYWRIGHT_CHANNEL=chrome` to use the installed Chrome.
  - `e2e/agent-setup.spec.ts` runs the agent setup scenario end to end. The built MCP server (`apps/mcp-server`; `pnpm build` builds it) runs as a service on a free port; an agent connects to it by URL with a new Agent key and sets up a Pricing Plan, Pricing Table, Publishable Key and Webhook Endpoint in Test Mode, and a page holding its snippet pays through the Test Gateway. The Console is not run: the spec reads the API routes behind the Console's screens.

## Return page

Redirect gateways send the Customer back to `/return` (`src/app/return/page.tsx`, `src/return/`). The checkout page builds that URL (`returnPageUrl()`) with the Payment id, the Publishable Key, the host page's origin and the Pricing Table's language, theme and main colour (`theme`, and `color` without its `#`); the host page the Customer started from and the snippet's success and cancel URLs are kept with the checkout session. A URL without a theme or colour, as given to gateways before they were added, is shown in the design system's own light theme. The page is rendered with these parameters alone, so what a gateway adds is never echoed. The page reads the Payment's status from the API (never from the gateway's query parameters), asks Payment Core once to query the gateway, reads it again while the Payment is processing (on each Realtime Update, and by polling, for up to 5 minutes), and then forwards: the snippet's URL, else the Pricing Plan's, else the host page. Browser-supplied URLs count only on the key's allowed origins.

The URL it forwards to gets a `paymentId=<id>` query parameter (any query parameters and fragment it already has are kept), so the Organization's page knows which Payment the Customer is coming back from. The id is not proof of payment: anyone can type it into a URL. The receiving server must read the Payment with its API Key (`GET /api/payments/:id`) and grant access only on the signed `payment.succeeded` Webhook.

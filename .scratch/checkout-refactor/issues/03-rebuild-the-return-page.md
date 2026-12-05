# 03: Rebuild the return page

**What to build:** a Customer coming back from a redirect PaymentGateway sees the result on a Next.js page with the Console's design, in the Pricing Table's language, colour and theme, and is forwarded as before. This is the first rebuilt page, so it sets up what the checkout page will reuse. Spec: [../spec.md](../spec.md).

**Blocked by:** 01: Extract the shared UI package; 02: Run the checkout app on Next.js.

**Status:** resolved

- [x] The page uses the shared components and theme and the self-hosted Lexend font.
- [x] The Organization's main colour takes the place of the primary colour, and its light or dark theme and language apply.
- [x] Same steps, content and wording as before; a restyle only.
- [x] `script-src` allows Next.js inline scripts only by a per-request nonce and never gets `'unsafe-inline'`; all other directives are unchanged.
- [x] HTTP tests check that the nonce differs between requests; an end-to-end test checks that no script is blocked.
- [x] The existing redirect end-to-end cases and return-context unit tests pass without weaker assertions.
- [x] Documentation and screenshots showing this page are updated.

## Answer

Done in `d8cc41d` (`refactor(checkout): rebuild the return page on Next.js with the shared design system`) and `c2cfe98` (`feat/checkout-refactor` merged into the ticket branch), merged into `feat/checkout-refactor` by `0d1e371` without conflicts. At the merge, install, lint, type check, unit tests (HTTP tests included) and build passed for the whole repo. End-to-end tests were not rerun there (the merged tree is identical to `c2cfe98`); the end-to-end checkboxes rest on the ticket branch's last checkout run, recorded as passed in its `test-results/.last-run.json`. GitHub CI has not run: nothing is pushed.

No Console documentation screenshot shows the return page, so only the text documentation changed.

Notes:

- The checkout page now adds `theme=` and `color=` to the return URL. Links made before this fall back to the design system's default light theme.

For ticket 04:

- Add `src/app/checkout/page.tsx` in place of `route.ts`.
- Add a `/checkout` branch in `src/proxy.ts` using `noncePage`. `proxy` becomes async for `frameAncestors`; `search` keeps only `key` and `hostOrigin`.
- `checkoutPagePolicy` needs the nonce. It keeps `https://js.stripe.com`, without `'strict-dynamic'`, and gets `connect-src 'self'` in development only.
- Reuse `PageShell`, `lookOf`, `src/components/status.tsx` and `src/components/font.ts`.
- `appearance()` in `src/page/stripe.ts` reads `data-theme` and `--pb-main`, which `PageShell` does not set: change it and its test.
- Keep passing `this.look` into `returnPageUrl`.
- `src/server/html.ts` can be deleted.

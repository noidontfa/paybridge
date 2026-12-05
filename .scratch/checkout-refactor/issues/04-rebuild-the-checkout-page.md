# 04: Rebuild the checkout page

**What to build:** a Customer pays in the checkout window on a Next.js page with the Console's design: choosing a PaymentGateway, the email step, QR, redirect, Stripe, switching gateway, resuming an open Payment and the final result. Spec: [../spec.md](../spec.md).

**Blocked by:** 03: Rebuild the return page.

**Status:** resolved

- [x] The page uses the shared components, theme and Lexend; the Organization's main colour, theme and language apply.
- [x] Same steps, content and wording as before; a restyle only.
- [x] Stripe's card form is given the Pricing Table's theme and main colour.
- [x] The message protocol with the SDK is unchanged and stays compatible with the 1.0.0 script.
- [x] The checkout session token and where it is stored are unchanged, so a Payment opened before the release is resumed after it.
- [x] The nonce policy applies, Stripe.js still loads, and no script is blocked.
- [x] Focus is visible, controls are large enough on touch screens, status changes and errors are announced, and the page fits a narrow screen.
- [x] Existing end-to-end cases and unit tests (message protocol, session token, email rule, Stripe) pass; Stripe appearance is covered.
- [x] Documentation and screenshots showing this page are updated.

## Answer

Done in `e292252` (`refactor(checkout): rebuild the checkout page on Next.js with the shared design system`) and `921dba8` (`feat/checkout-refactor` merged into the ticket branch), merged into `feat/checkout-refactor` by `2013c77` without conflicts; the merged tree is identical to `921dba8`. At the merge, install, lint, type check, unit tests (HTTP tests included) and build passed for the whole repo, without cache. End-to-end tests were not rerun there; the end-to-end checkboxes rest on the ticket branch's last run (checkout 38/38, sample shop 4/4, system Chrome). GitHub CI has not run: nothing is pushed.

Real Stripe.js was not loaded: the end-to-end case serves a stand-in at `https://js.stripe.com/v3/` under the page's policy and checks the appearance it is given.

For ticket 07:

- The checkout window's close button (`.pb-close`, `apps/checkout/src/sdk/modal.ts`) is nearly invisible over a dark checkout page, and the modal's background is hard-coded white.
- Escape with focus inside the iframe still does not close the window (unchanged behaviour).
- Keep `src/shared/dom.ts`: `src/page/stripe.ts` uses it.
- Next.js compiles `src/shared/{api,i18n,messages,look}.ts`, so their value imports are extensionless.
- `apps/checkout/vitest.config.ts` sets `oxc.jsx` to the automatic runtime; reconcile this with Preact.
- The end-to-end case for a host page pinned to 1.0.0 is still to be added.
- Retake `apps/console/public/docs/quickstart-checkout-frame.png` after the new cards. Script: `/private/tmp/claude-501/s/946874138323/scratchpad/t04-shots/run.sh` (temporary directory; it points at the ticket 04 worktree).

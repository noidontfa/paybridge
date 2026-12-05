# 07: Share the price card, rebuild the SDK in Preact and release 1.1.0

**What to build:** Organizations' pages show new price cards and a new checkout window built in Preact, and the Console's preview of a Pricing Table draws exactly the same card. Released as 1.1.0 without breaking any pasted snippet. Spec: [../spec.md](../spec.md), ADR 0016.

**Blocked by:** 04: Rebuild the checkout page; 06: Prototype the shared price card.

**Status:** resolved

Shared card

- [x] A new shared package holds the price card and its plain stylesheet; it takes the Pricing Table's look and Pricing Plans, reports the chosen one and calls no API.
- [x] The card keeps the SDK's content and order (description above price).

SDK

- [x] Cards and checkout window are built in Preact, drawn in a Shadow DOM, styled with plain CSS from the shared design tokens, sized in `px`, in the system font, with no Tailwind and nothing global added to the host page.
- [x] Snippet attributes, callbacks, `paybridge:*` events, console messages, Escape to close and the message protocol are unchanged.
- [x] An end-to-end test checks that sizes hold on a host page with an unusual base font size.
- [x] The new bundle size (minified and gzipped) is reported; before the rebuild it was 15.1 KB and 5.9 KB.

Release

- [x] The version is 1.1.0, served at the major-version and exact-version addresses.
- [x] The 1.0.0 script, built from the code before this ticket's changes, is kept as a frozen file and served at its exact-version address with the same caching and configuration wrapping.
- [x] HTTP and end-to-end tests check that 1.0.0 is served unchanged and can still buy through the new checkout window.

Console preview

- [x] The preview draws the shared card with React inside a Shadow DOM, updates while editing, cannot buy and shows no PaymentGateways.
- [x] The component tests get a helper to look inside the Shadow DOM and, with the Console's Pricing Table end-to-end test, check the same things as before.

- [ ] All tests and CI pass; documentation and screenshots showing the cards are updated.

## Answer

Done in `1b59ce3` (SDK 1.1.0, frozen 1.0.0 script), `8528317` (shared price card, `@paybridge/price-card`), `9ed401f` (SDK rebuilt in Preact) and `a82e690` (docs, card screenshots), merged into `feat/checkout-refactor` by `59a9b5f` without conflicts; the merged tree is identical to `a82e690`.

- Bundle size: 33,967 B minified / 13,201 B gzipped; 1.0.0 is 15,071 / 5,956.
- At the merge, `pnpm install --frozen-lockfile` and `turbo lint typecheck test build` passed (26/26), all of them turbo cache hits replayed from runs of the same tree. The API e2e suite and `test:int` were not run there.
- Browser end-to-end tests were not rerun at the merge; those checkboxes rest on the ticket branch's runs (checkout 42/42, sample shop 4/4, Console 92/92, system Chrome).
- "All tests and CI pass; documentation and screenshots showing the cards are updated" stays unticked: the documentation and screenshots are updated, but GitHub CI has not run (nothing is pushed).
- The Console Docker build was not run, though its Dockerfile now copies `packages/price-card`.
- Escape with focus inside the iframe still does not close the checkout window, as before.

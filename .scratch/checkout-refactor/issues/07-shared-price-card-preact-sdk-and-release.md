# 07: Share the price card, rebuild the SDK in Preact and release 1.1.0

**What to build:** Organizations' pages show new price cards and a new checkout window built in Preact, and the Console's preview of a Pricing Table draws exactly the same card. Released as 1.1.0 without breaking any pasted snippet. Spec: [../spec.md](../spec.md), ADR 0016.

**Blocked by:** 04: Rebuild the checkout page; 06: Prototype the shared price card.

**Status:** ready-for-agent

Shared card

- [ ] A new shared package holds the price card and its plain stylesheet; it takes the Pricing Table's look and Pricing Plans, reports the chosen one and calls no API.
- [ ] The card keeps the SDK's content and order (description above price).

SDK

- [ ] Cards and checkout window are built in Preact, drawn in a Shadow DOM, styled with plain CSS from the shared design tokens, sized in `px`, in the system font, with no Tailwind and nothing global added to the host page.
- [ ] Snippet attributes, callbacks, `paybridge:*` events, console messages, Escape to close and the message protocol are unchanged.
- [ ] An end-to-end test checks that sizes hold on a host page with an unusual base font size.
- [ ] The new bundle size (minified and gzipped) is reported; before the rebuild it was 15.1 KB and 5.9 KB.

Release

- [ ] The version is 1.1.0, served at the major-version and exact-version addresses.
- [ ] The 1.0.0 script, built from the code before this ticket's changes, is kept as a frozen file and served at its exact-version address with the same caching and configuration wrapping.
- [ ] HTTP and end-to-end tests check that 1.0.0 is served unchanged and can still buy through the new checkout window.

Console preview

- [ ] The preview draws the shared card with React inside a Shadow DOM, updates while editing, cannot buy and shows no PaymentGateways.
- [ ] The component tests get a helper to look inside the Shadow DOM and, with the Console's Pricing Table end-to-end test, check the same things as before.

- [ ] All tests and CI pass; documentation and screenshots showing the cards are updated.

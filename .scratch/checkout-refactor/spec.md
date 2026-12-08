Status: ready-for-agent

# Spec: Rebuild the checkout app on frameworks, with the Console's design system

Settled by grilling on 2026-12-05. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md). Research: [what to build the embedded SDK with](research-sdk-framework.md). Architecture decisions: [ADR 0003](../../docs/adr/0003-stripe-via-paymentintent-not-checkout.md), [ADR 0004](../../docs/adr/0004-console-reaches-api-only-through-its-bff.md), [ADR 0009](../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md), [ADR 0012](../../docs/adr/0012-gateway-connections-per-mode-and-a-built-in-test-gateway.md) and [ADR 0016](../../docs/adr/0016-the-embedded-sdk-uses-preact-and-plain-css.md).

## Problem Statement

The checkout app, the public side of the Embedded Checkout, is written as a plain Node.js application. Its server, HTML, styles and DOM updates are all hand-made. A developer working on it cannot use the frameworks, conventions or components used for the Console, so every change to a page costs more than it should.

It also looks like a different product. The checkout pages have their own colours, type, shapes and controls, unrelated to the Console. The Console's preview of a Pricing Table is a second, separate drawing of the price cards, and it has already drifted from what Customers see (the price and the description are in a different order).

## Solution

Rebuild the checkout app on frameworks and give it the Console's design system, without changing what it does.

- The checkout page, the return page, the Test Gateway page and the server move to Next.js, still as an app of its own.
- The embedded SDK (price cards and checkout window) is rebuilt in Preact.
- The theme and the shared components move into a package that the Console and the checkout app both use.
- The price card is written once and drawn both by the SDK and by the Console's preview.

Snippets that Organizations have already pasted into their pages keep working. The Organization's own look for a Pricing Table (main colour, light or dark theme, language, button text) still applies.

## User Stories

### Organization's developer

1. As an Organization's developer, I want the snippet I already pasted to keep working unchanged, so that the rebuild costs me nothing.
2. As an Organization's developer, I want every `data-*` attribute of the snippet to mean what it meant before, so that my configuration still applies.
3. As an Organization's developer, I want the success, cancel and error callbacks and the `paybridge:*` events to fire at the same moments with the same detail, so that my page's behaviour does not change.
4. As an Organization's developer, I want the script to stay at the same major-version address, so that I receive the new version without editing my page.
5. As an Organization's developer who pinned version 1.0.0, I want that address to keep serving the same script, so that my page does not break when a new version is released.
6. As an Organization's developer who pinned version 1.0.0, I want the old script to keep working with the new checkout window, so that my Customers can still pay.
7. As an Organization's developer, I want to be able to pin the new version, so that I control when my page changes again.
8. As an Organization's developer, I want the script to stay small, so that it does not slow my page down.
9. As an Organization's developer, I want the script not to add fonts, styles or other global changes to my page, so that embedding it has no side effects.
10. As an Organization's developer, I want the price cards to look the same whatever styles my page has, so that I do not have to debug them.
11. As an Organization's developer, I want the price cards and the checkout window to keep their size whatever base font size my page sets, so that they never look shrunken or oversized.
12. As an Organization's developer, I want the same clear console messages when the snippet cannot work, so that I can fix my setup.
13. As an Organization's developer, I want the security rules about which websites may frame the checkout to stay as they are, so that nobody else can use my Publishable Key on their site.

### Customer

14. As a Customer, I want the price cards to show the same information as before in a clear, consistent design, so that I can choose a Pricing Plan.
15. As a Customer, I want the recommended Pricing Plan to stay clearly marked, so that I can choose quickly.
16. As a Customer, I want the cards and checkout pages in the Pricing Table's language, so that I can understand them.
17. As a Customer, I want the Organization's main colour and light or dark theme on the cards and checkout pages, so that the purchase still feels part of the Organization's site.
18. As a Customer, I want the checkout window to follow the same steps and wording as before, so that nothing about paying is new to learn.
19. As a Customer, I want to see a QR code and have the window notice my payment by itself, so that I can pay from my banking app as before.
20. As a Customer, I want to be sent to a redirect PaymentGateway and come back to a return page showing my result, so that I end up on the Organization's site.
21. As a Customer, I want Stripe's card form to match the Pricing Table's theme and main colour, so that it does not look pasted in.
22. As a Customer, I want to be asked for my email when the Organization asks for it, with a clear message if it is invalid, so that I can correct it.
23. As a Customer, I want to switch PaymentGateway after a failed or abandoned attempt, so that I can pay another way.
24. As a Customer who closes and reopens the checkout, I want to continue the same open Payment, so that I never pay twice.
25. As a Customer who already had a checkout open before the new version was released, I want my open Payment to be resumed afterwards, so that the release does not start a second Payment.
26. As a Customer using a keyboard, I want a visible focus indicator and to be able to close the checkout window with Escape, so that I can pay without a mouse.
27. As a Customer on a touch screen, I want controls large enough to tap, so that I do not hit the wrong one.
28. As a Customer using a screen reader, I want included and not-included features, status changes and errors to be announced, so that I know what is happening.
29. As a Customer on a narrow screen, I want the cards and checkout pages to fit, so that I can pay from my phone.
30. As a Customer, I want a Pricing Plan that cannot be bought to say payment is not available, without technical details, so that I am not confused.

### Tester of an integration

31. As someone testing in Test Mode, I want the Test Gateway page to offer the same outcomes as before, so that I can try every ending of a PaymentTransaction.
32. As someone testing, I want the Test Gateway page to use the Console's design and follow my device's light or dark setting, so that it is comfortable to use and clearly part of PayBridge.
33. As someone testing, I want the Test Gateway page to keep working without running any script, so that it stays as locked down as before.
34. As someone testing through a tool, I want to submit the Test Gateway form to the same address with the same fields, so that existing automation keeps working.

### Organization Admin and Operator

35. As an Organization Admin, I want the Console's preview of a Pricing Table to draw exactly the card a Customer sees, so that I can trust it before publishing.
36. As an Organization Admin, I want the preview to be unaffected by the Console's own styles, so that it does not differ from my website.
37. As an Organization Admin, I want the preview to keep updating as I edit the look and the Pricing Plans, so that I can adjust them quickly.
38. As an Operator, I want the Console to look and behave as before, so that moving shared parts out of it does not disturb my work.

### Developer of PayBridge

39. As a developer of PayBridge, I want the checkout pages built with the same framework as the Console, so that I can move between them easily.
40. As a developer of PayBridge, I want the theme defined in one place, so that a colour or shape change reaches every surface.
41. As a developer of PayBridge, I want shared components in one package, so that I fix a component once.
42. As a developer of PayBridge, I want the price card written once, so that the SDK and the preview cannot drift.
43. As a developer of PayBridge, I want to start the checkout app with the same command, port and environment variables, so that my local setup keeps working.
44. As a developer of PayBridge, I want the checkout app's README and the local testing guide to describe the new build, so that I can run and test it.
45. As a developer of PayBridge, I want the rebuild delivered in stages that each pass the end-to-end tests, so that each can be reviewed and rolled back on its own.

## Implementation Decisions

### Scope and compatibility

- Only the checkout app changes how it is built. The API, including its NestJS checkout module, is not changed.
- Unchanged: the snippet contract, the public addresses (versioned SDK, checkout page, return page, Test Gateway page, health check), the `paybridge:*` events and callbacks, the API calls, environment variables, the checkout session token and where it is stored, and the steps, content and wording of every page.
- The checkout app stays a separate public application from the Console (ADR 0004) and calls only the API's public checkout and Test Gateway endpoints (ADR 0009, ADR 0012).

### Pages and server: Next.js

- The checkout page, return page, Test Gateway page and the server become a Next.js App Router application, replacing the hand-written Node server.
- The app still holds no state.
- Deployment settings are still read when the server starts, so one build can run in any environment.
- Security headers stay as they are today, with two exceptions listed below. The checkout page's `frame-ancestors` is still decided per request by asking the API which origins may frame it, and is `'none'` when the key or host page is refused.
- Exception 1, checkout and return pages: Next.js needs inline scripts, so `script-src` additionally allows them by a per-request nonce. `'unsafe-inline'` is never added to `script-src`.
- Exception 2, Test Gateway page: it keeps `script-src 'none'`. To load the design system's stylesheet and font, its policy additionally allows styles and fonts from the app's own origin only (approved 2026-12-05).
- The Test Gateway page is server-rendered with plain HTML forms. `GET` and `POST` stay on the same address and accept the same URL-encoded fields, with the same size limit, status codes and redirect. Verify this early in stage 2: it is the part that fits Next.js least. In particular, the page sends `Referrer-Policy: no-referrer`, which may conflict with the origin check of Next.js server actions.

### SDK: Preact

- The price cards and the checkout window are rebuilt in Preact and still drawn inside a Shadow DOM, still as one plain script tag (ADR 0016).
- They are styled with plain CSS that uses the shared design tokens. Sizes are in `px` inside the SDK, so the host page's base font size has no effect. Tailwind is not used inside the Shadow DOM.
- Embedded surfaces keep the system font. No font is added to or downloaded by the host page.
- The SDK stays part of the checkout app, is still bundled on its own, is wrapped with the deployment configuration as today, and is served at the same addresses.
- The message protocol between the SDK and the checkout page stays compatible with version 1.0.0.

### Versions

- The rebuild is released as 1.1.0. The major-version address serves it.
- The 1.0.0 script is kept as a frozen built file and still served at its exact-version address with the same caching, wrapped with the deployment configuration as before.

### Design system

- A new shared UI package holds the theme (colours, radius, shadows, control sizes, focus indicator, type scale) and the components that both the Console and the checkout app use. Parts only the Console uses (navigation, charts, data tables and the like) stay in the Console.
- Checkout, return and Test Gateway pages use these components and the Lexend font, self-hosted.
- The Organization's main colour takes the place of the primary colour on cards and checkout pages. Its theme, language and button text apply as today. Text on the main colour is treated as it is today.
- The Test Gateway page follows the device's light or dark setting.
- Stripe's card form is given the Pricing Table's theme and main colour.
- The redesign is a restyle only: no new layouts, steps or content.

### One price card

- A second shared package holds the price card, with its plain stylesheet. The SDK draws it with Preact (through its React compatibility layer) and the Console preview draws it with React.
- The card is limited to what behaves the same in both. It takes the Pricing Table's look and Pricing Plans as input and reports which Pricing Plan was chosen; it does not call the API.
- The card follows the SDK's current content and order (description above price), which ends the preview's drift.
- The Console preview draws the card inside a Shadow DOM, so Console styles cannot change it. As today, the preview cannot buy anything and does not show which PaymentGateways are enabled.
- Build a throwaway prototype of the shared card on both Preact and React before building on it. If it cannot be shared cleanly, stop and bring that back as a decision.

### Delivery in stages

Each stage leaves all tests passing.

1. Extract the shared UI package from the Console, with no visible change to the Console.
2. Move the server, checkout page, return page and Test Gateway page to Next.js with the new design.
3. Prototype the shared price card, then rebuild the SDK in Preact, switch the Console preview to the shared card and release 1.1.0.

## Testing Decisions

A good test checks only what a Customer, an Organization's page, a browser or an HTTP client can observe. It never depends on which framework drew something. No new test seams are introduced.

- **Browser, end to end (main seam, existing).** The Playwright suite runs the built checkout app against the real, seeded API with plain HTML host pages on an allowed and a disallowed origin. Its existing cases are the acceptance bar for unchanged behaviour; selectors may change, what is asserted may not weaken. Add:
  - cards and checkout window keep their size on a host page with an unusual base font size;
  - the checkout and return pages run under the nonce policy with no blocked script;
  - the Test Gateway works with scripting turned off;
  - a host page pinned to 1.0.0 can still buy through the new checkout window.
- **HTTP (existing, rewired).** The current server tests drive the checkout app's HTTP surface against a stand-in API: security headers, framing rules, SDK addresses and caching, Test Gateway behaviour. They start the hand-written server in-process today; they should start the built app instead and keep the same checks. Add that the 1.0.0 address serves the frozen script, and that the nonce differs between requests.
- **Console preview (existing).** The Pricing Table editor's component tests and the Console's Playwright test for Pricing Tables keep checking the same things. The component tests need a small helper to look inside the preview's Shadow DOM.
- **Unit tests of pure logic (existing).** Message protocol, session token, return context, email rule and Stripe handling keep passing, with only import changes and the added Stripe appearance.
- **Shared UI package.** Covered by the Console's existing component and end-to-end tests. No screenshot comparison tests; the new look is reviewed by eye.
- The end-to-end scenario in which an agent sets up a test shop, and the sample shop's tests, must keep passing.

## Out of Scope

- Any change to the API, including its checkout module.
- New checkout features, flows, layouts or wording, such as an order summary or a new way of choosing a PaymentGateway.
- Rendering the price cards in an iframe instead of a Shadow DOM.
- New Pricing Table look options.
- A visual redesign of the Console.
- Merging the checkout app into the Console.

## Further Notes

- Today's SDK is 15.1 KB minified and 5.9 KB gzipped. Report the new size in the stage 3 review.
- The checkout app's README, the local testing guide and any Console documentation screenshots that show checkout surfaces need updating in the stage that changes them.
- The glossary needs no new terms.

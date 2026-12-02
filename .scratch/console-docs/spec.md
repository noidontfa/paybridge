Status: ready-for-agent

# Spec: Console Docs

Source: grilling session on 2026-12-02, updated after the [Sample Shop](../sample-shop/spec.md) merge. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md); no new terms. Architecture: [ADR 0004](../../docs/adr/0004-console-reaches-api-only-through-its-bff.md) (the Console reaches the API only through its BFF). No new ADR: MDX in the Console is easy to reverse and not surprising.

## Problem Statement

The Console has a Docs item in its sidebar, but it opens a "coming soon" placeholder. An Organization Admin who has just been invited to PayBridge has nowhere to learn what each Console section is for, or how to go from nothing to a first working Payment. They must guess the order (Gateway Connection, Pricing Plan, Pricing Table, Publishable Key, snippet, Webhook Endpoint, API Key) and the difference between Test and Live Mode, and a developer wiring up the API has no in-product guide to the keys and Webhooks they need.

## Solution

Replace the placeholder with a Docs area inside the Console, written for Organization Admins and Super Admins (Operators do not see it).

- **Two guided tracks that take a reader to a first paid Payment**: a Quickstart for Embedded Checkout, and an API-integration guide. Both run in Test Mode with the Test Gateway, so no gateway credentials are needed.
- **A Go-live guide**: connect a real PaymentGateway, create Live keys, copy a Test Pricing Plan into Live.
- **A reference entry for every Console section**, grouped as the sidebar is, including the developer sections and the Platform area for Super Admins.
- **A concepts page** that explains Mode, Gateway Connection, Review (shown in the Console as "Exceptions"), Webhook versus Callback, and the other terms a reader meets.
- **Pictures**: screenshots of the real Console screens, one flow diagram, and screenshots of the Test Gateway page where the tester chooses how the attempt ends.
- Written in English, in MDX files that are easy to edit, with a table of contents driven by one list.

## User Stories

1. As an Organization Admin, I want a Docs entry in the sidebar that opens a real overview, so that I know where to start.
2. As an Organization Admin, I want an overview diagram of the whole payment flow, so that I see how Gateway Connection, Pricing Plan, Pricing Table, keys, Payment and Webhook fit together before I read the details.
3. As an Organization Admin, I want a Quickstart that takes me from an empty Organization to a paid Payment in Test Mode, so that I can see PayBridge work without real money.
4. As an Organization Admin following the Quickstart, I want each step to say which Console page to open and show a picture of it, so that I never have to guess where to click.
5. As an Organization Admin, I want the Quickstart to tell me to switch the Console to Test Mode first, so that I do not create Live data by mistake.
6. As an Organization Admin, I want the Quickstart to use the built-in Test Gateway, so that I do not need gateway credentials to try it.
7. As an Organization Admin, I want to be shown how to create a Pricing Plan, add it to a Pricing Table and mark one as recommended, so that I can build the table my Customers will see.
8. As an Organization Admin, I want to be shown how to create a Test Publishable Key and set its allowed origins, so that the snippet works on my page.
9. As an Organization Admin, I want to copy the Embedded Checkout snippet and see what each attribute does, so that I can paste it into my page and customise it.
10. As an Organization Admin, I want to see the Test Gateway page and what each outcome means (paid, declined, left pending, paid a different Amount, paid late), so that I can rehearse the cases my system must handle.
11. As an Organization Admin, I want to be shown where the finished Payment appears in the Console, so that I can confirm the flow worked.
12. As an Organization Admin, I want the Quickstart to end with creating a Webhook Endpoint and seeing a Webhook delivery, so that I know my system will be told about the Payment.
13. As a developer, I want an API-integration guide that creates an API Key, creates a Payment with an Upstream Reference, redirects the Customer to the NextAction and receives the Webhook, so that I can integrate from my own server.
14. As a developer, I want curl and Node examples that match the API's real field names, so that I can copy them and they work.
15. As a developer, I want the guide to explain how to verify a Webhook's signature and why Webhooks may arrive more than once and in any order, so that my handler is correct.
16. As a developer, I want a link from the guide to the API's Swagger reference, so that I can find every endpoint.
17. As a developer, I want the guide to explain that I can ask the Test Gateway for a result with a Test API Key, so that I can automate tests.
18. As an Organization Admin, I want a Go-live guide, so that I know what to change when I move from Test to Live.
19. As an Organization Admin, I want the Go-live guide to explain connecting a real Gateway Connection, creating Live API Keys and Publishable Keys, and copying a Test Pricing Plan into Live, so that I do not rebuild it by hand.
20. As an Organization Admin, I want it made clear that Test and Live data never mix and that Live Publishable Keys work only on secure websites, so that I am not surprised.
21. As an Organization Admin, I want a reference entry for every sidebar section saying what it is, who can see it and its main actions, so that I understand the whole Console.
22. As an Organization Admin, I want the Payments reference to explain a Payment, its PaymentTransactions and statuses, so that I can read the Payment detail page.
23. As an Organization Admin, I want the Exceptions entry to say that Exceptions are Reviews and to list the review reasons and how an Operator resolves one, so that I understand the label.
24. As an Organization Admin, I want the Gateways, Callbacks, Webhook deliveries, Events and Audit log entries to explain how they differ (a Callback is inbound from a PaymentGateway; a Webhook is outbound to me), so that I know which to open when something goes wrong.
25. As an Organization Admin, I want the Checkout entries (Pricing Plans, Pricing Tables) to explain archiving, copying to Live and what happens when a Pricing Table is deleted, so that I do not break a live page.
26. As an Organization Admin, I want the Settings entries (Users, Invitations, API Keys, Publishable Keys, Gateway Connections, Webhook Endpoints) to explain each, including that keys are shown once, so that I manage them safely.
27. As an Organization Admin, I want the Roles and Permissions explained, so that I know what an Operator can and cannot do.
28. As a Super Admin, I want a Platform entry explaining Organizations, suspension and Super Admins, so that I can run the platform.
29. As an Organization Admin, I want the Refunds item explained as coming soon, so that I do not look for it.
30. As an Organization Admin, I want a concepts page with plain-language definitions that match the glossary, so that the same words mean the same thing everywhere.
31. As an Organization Admin, I want a table of contents on every docs page and links between related pages, so that I can move around without going back to the sidebar.
32. As an Operator, I want Docs hidden from me and its URLs to show me nothing, so that the sidebar only shows what I may use.
33. As a maintainer, I want to add a docs page by writing one MDX file and adding one line to a list, so that docs stay easy to keep up to date.
34. As a maintainer, I want the screenshots to be regenerated by one command, so that I can refresh them when the UI changes.
35. As a maintainer, I want a test that fails when a docs page is missing its file or an image it references is missing, so that the docs do not rot silently.
36. As a developer, I want the docs to point me at the runnable sample shop and say which of its parts to copy (the snippet block and the Webhook receiver), so that I can start from working code.
37. As an Organization Admin, I want the docs to say that a Publishable Key's allowed origins must include the page's origin even in Test Mode, so that I understand why the checkout frame stays empty on an origin I forgot to add.
38. As a developer, I want the docs to say that the success and cancel URLs get `?paymentId=` added and that this id proves nothing, so that my result page reads the Payment with my API Key.
39. As an Organization Admin, I want screenshots that show only sample data and placeholder keys, so that no real secret or customer data is in the docs.

## Implementation Decisions

- **New docs feature in the Console**, following the Console's structure: routes under `app/` are thin and only import from the feature; content lives with the feature.
- **MDX** is enabled for the Console using Next.js's own MDX support (the Next version here has breaking changes, so the guide shipped with it is read before any config is written). Content is one MDX file per page.
- **Page list as single source of truth**: one typed list (title, route, group, order, content) drives the left-hand table of contents, previous/next links, and the integrity test. Adding a page means one MDX file and one list entry.
- **Routes**: an overview at the docs root with the flow diagram; a Quickstart; an API-integration guide; a Go-live guide; a concepts page; and one reference page per sidebar group (Payments, Developers, Checkout, Settings, Platform).
- **Access**: the Docs sidebar item and the docs routes are gated on a Permission that Organization Admins and Super Admins hold and Operators do not (an existing one such as the API-key management Permission is reused; no new Permission). Access is decided by Permission, never by Role name, as in the glossary. The Platform reference page is shown only to those who can see the Platform area.
- **Small MDX component set**: a numbered Step, a Screenshot (image with caption and fixed width), a Callout (note / warning / admin-only), and a code Snippet with copy. No other components.
- **Screenshots**: a Playwright script run by hand (not in CI) takes them in mock mode at one fixed viewport in light mode, saving into the Console's public folder under a docs directory. They use mock data only; any key shown is a placeholder. Screenshots of the Test Gateway page come from one real run (Test Mode against the running API and checkout app), because that page is served by the checkout app, not the Console.
- **Diagram**: one flow diagram as an SVG, theme-aware.
- **Code samples**: curl and Node (fetch). Field names are checked against the API's Swagger spec. The Embedded Checkout snippet is shown exactly as the Console generates it, using the shared snippet contract.
- **The sample shop is the Quickstart's host page.** After seeding, the sample shop (port 5175) already has a Test Publishable Key, Pricing Table and Webhook Endpoint, so the real run for the screenshots uses it; the Quickstart tells readers to run it for a working example, then repeat the steps in the Console for their own page. The docs link to its README instead of copying code that could drift.
- **Webhook facts to state exactly as the sample shop shows them**: the `paybridge-signature` header is an HMAC-SHA256 of `<t>.<raw body>` with a five-minute tolerance; every payload carries its Mode; there is no failure event kind, so a declined attempt leaves the Payment open and the Customer may retry; access is granted only on a verified `payment.succeeded`, never from the redirect or the snippet's callbacks; the Payment is read with `GET /api/payments/:id` and an API Key.
- **Quickstart mirrors the existing end-to-end test** that pays through the Test Gateway page; steps are verified against one real run before they are written.
- **Naming**: the docs say "Docs" for this area and "API reference (Swagger)" for the API's own page, to avoid two things called Docs. "Exceptions" is explained as the Console's label for Reviews.
- **Language**: English only. No glossary changes and no ADR.

## Testing Decisions

- A good test checks what a reader or maintainer can observe (a page opens, the table of contents is right, an image shows, an Operator is turned away), not how MDX is configured.
- **One seam: the Console's Playwright suite in mock mode** (the same seam the other Console screens use). It checks that an Admin sees the Docs item and each docs route renders with its table of contents; that an Operator does not see the item and gets no docs at the routes; that every image on each page loads; and that the Quickstart's snippet block matches what the Pricing Table screen produces.
- A small unit test on the page list checks that every entry has a content file and every image path referenced by the content exists. This guards against rot cheaply.
- Prior art: the Console's existing Playwright specs for Pricing Tables and Publishable Keys, the sidebar's navigation test, and the end-to-end test that pays through the Test Gateway page.
- The screenshot script is a tool, not tested; its output is checked by the image-exists test.

## Out of Scope

- Searching across docs, versioned docs, or translations.
- A public docs site: the docs are only inside the signed-in Console.
- Copying the sample shop's code into the docs.
- Docs for Operators (they cannot open the area).
- Documenting Refunds beyond "coming soon".
- Language SDKs beyond curl and Node, or an API reference of our own (Swagger remains the reference).
- Per-Organization customisation of the docs.
- Changes to the glossary or to any ADR.

## Further Notes

- The seven tickets in `issues/` are ordered; 03 to 07 depend on 01 and 02. Tickets 03 and 04 should be written against a real run of the flow, not from memory.
- The API's Swagger is served at its own `/docs` path on the API origin. The docs link to it by its configured URL and never assume the path.

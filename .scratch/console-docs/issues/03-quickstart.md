# 03: Quickstart: Embedded Checkout in Test Mode

**What to build:** A reader goes from an empty Organization to a paid Payment in Test Mode: switch to Test Mode, check the Test Gateway connection, create a Pricing Plan, build a Pricing Table with a recommended plan, create a Test Publishable Key with allowed origins, copy the snippet and understand each attribute, pay through the Test Gateway page and understand each outcome, find the Payment in the Console, add a Webhook Endpoint and see a delivery. Written from one real run using the sample shop as the host page (seed, dev, open the shop on port 5175), linking to its README. It explains that success and cancel URLs get ?paymentId= added and prove nothing, and that allowed origins are needed in Test Mode too (an empty checkout frame means a missing origin).

**Blocked by:** 01, 02

**Status:** resolved

See [spec](../spec.md).

- [x] Each step names its Console page and has a picture, including the Test Gateway page
- [x] Steps match the real flow and the existing Test Gateway end-to-end test
- [x] The snippet shown matches what the Pricing Table screen generates
- [x] Playwright: page renders with table of contents and all images load

## Comments

The Test Gateway picture cannot come from mock mode (the page is served by the checkout app), so it is taken by the second command `pnpm docs:screenshots:test-gateway` against a real stack. The Payments picture in step 5 is Live-Mode sample data; its caption says so and the step tells the reader to keep Test Mode on.

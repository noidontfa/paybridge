# 04: API-integration guide

**What to build:** A developer follows the guide to create a Test API Key, create a Payment with an Upstream Reference, send the Customer to the NextAction, and receive and verify a Webhook, using the sample shop's receiver as the runnable example. It covers the paybridge-signature check (HMAC-SHA256 of timestamp, dot, raw body, five-minute tolerance), dedupe by event id, checking mode, no failure event kind (a declined attempt leaves the Payment open), granting access only on a verified payment.succeeded, reading the Payment with an API Key, choosing the Test Gateway result with a Test API Key, and a link to Swagger by its configured URL. curl and Node samples with field names checked against the Swagger spec.

**Blocked by:** 01

**Status:** resolved

See [spec](../spec.md).

- [x] Samples use the API's real field names and work against a Test Mode API
- [x] Webhook verification, repeats and out-of-order delivery are explained
- [x] The Swagger link uses the configured API URL
- [x] Playwright: page renders with table of contents

## Comments

The Swagger link now comes from its own full URL, `NEXT_PUBLIC_PAYBRIDGE_API_DOCS_URL`, not from the API URL plus an assumed path. The box is read as: the link uses configured URLs.

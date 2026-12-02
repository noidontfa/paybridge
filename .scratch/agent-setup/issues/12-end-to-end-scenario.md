# 12: End-to-end scenario

**What to build:** The first scenario from the spec. A developer asks an agent to add a $10 plan to their test site. The agent sets it up, and a test Payment through the Test Gateway appears in the Console and as a Webhook delivery. See the [spec](../spec.md) (Solution).

**Blocked by:** 10 (MCP server), 11 (Console shows agent changes)

**Status:** ready-for-agent

- [x] An agent creates a $10 Test Pricing Plan, a Test Pricing Table, a Test Publishable Key for `localhost`, and a Test Webhook Endpoint, and returns the snippet.
- [x] A test Payment through the Test Gateway succeeds from the snippet.
- [x] The Payment appears in the Console and as a Webhook delivery to the endpoint.
- [x] The automated end-to-end test covers this full path.
- [x] No Live data is created at any step.

## Comments

- The automated test is `apps/checkout/e2e/agent-setup.spec.ts`. It is in the checkout app's Playwright run (real API, real checkout app, real browser), which CI already runs; `turbo.json` now builds the MCP server before it. It uses the seed's Acme Retail Organization, which no other spec in that run uses.
- Agent side: the built MCP server runs as its own process over stdio with an Agent key that the seed's Organization Admin creates through the Console's API route. The only calls in the setup are MCP tools. The returned snippet is pasted unchanged into a page on a free `localhost` port, which also receives the Webhooks. The agent also reads the Payment and its delivery back.
- The Pricing Plan is 250000 VND, not "$10": Pricing Plans are VND only.
- "A developer asks an agent": no language model is involved. The test makes the tool calls an agent would make, in a fixed order.

**"The Payment appears in the Console" (third box): what is covered**

- Automatically: what the Console's API gives a signed-in Organization Admin in Test Mode. The Payments list and Payment detail hold the Payment as succeeded; the Webhook deliveries list holds a succeeded delivery to the agent's endpoint; the Pricing Plans list says "Agent *label* (created by *name*)". The endpoint also receives the Webhook, and its signature verifies.
- Not automatically: the Console itself is not run. Signing in through its BFF, switching to Test Mode and drawing the Payments, Payment detail, Webhook deliveries and Pricing Plans screens from the real API's answers are not exercised. No harness runs the real API, checkout and Console together: the Console's CI end-to-end tests are mock-only (`e2e/agent-changes.spec.ts` covers the agent label there) and `test:e2e:real` is local only. None was built here.
- Checked by hand once (2026-12-02), not repeatable from the repo: the Console in real mode against the database that run left behind showed the Payment in the Payments list and in its detail (with its delivery as Delivered), the delivery under Webhook deliveries, and the agent label under Pricing Plans.

**No Live data (fifth box)**

- At the end the test reads the Organization's Live lists of API Keys, Pricing Plans, Pricing Tables, Publishable Keys, Webhook Endpoints, Payments and Webhook deliveries, and each is empty (the seed makes no Live data). It reads them through the API, not the database tables.
- The test deletes its Webhook Endpoint and revokes its Agent key afterwards; the rest of what it makes stays in the run's database.

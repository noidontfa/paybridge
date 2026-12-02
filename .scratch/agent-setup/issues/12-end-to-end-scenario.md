# 12: End-to-end scenario

**What to build:** The first scenario from the spec. A developer asks an agent to add a $10 plan to their test site. The agent sets it up, and a test Payment through the Test Gateway appears in the Console and as a Webhook delivery. See the [spec](../spec.md) (Solution).

**Blocked by:** 10 (MCP server), 11 (Console shows agent changes)

**Status:** ready-for-agent

- [ ] An agent creates a $10 Test Pricing Plan, a Test Pricing Table, a Test Publishable Key for `localhost`, and a Test Webhook Endpoint, and returns the snippet.
- [ ] A test Payment through the Test Gateway succeeds from the snippet.
- [ ] The Payment appears in the Console and as a Webhook delivery to the endpoint.
- [ ] The automated end-to-end test covers this full path.
- [ ] No Live data is created at any step.

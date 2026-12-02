# 06: Agent creates a Test Publishable Key and gets the snippet

**What to build:** An agent creates a Test Publishable Key for a site's origins and returns the Embedded Checkout snippet for a Test Pricing Table. See the [spec](../spec.md) (Agent-facing surface) and [ADR 0009](../../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md).

**Blocked by:** 03 (Agent key authentication and access rules), 05 (Agent creates a Test Pricing Table)

**Status:** ready-for-agent

- [ ] Create, list and revoke a Test Publishable Key with allowed origins.
- [ ] `localhost` and `127.0.0.1` origins on any port are accepted for a Test key. A key with no origins is refused.
- [ ] Returns the Embedded Checkout snippet for a Test Pricing Table and a Test Publishable Key, and states that it is a Test snippet.
- [ ] Integration test: the snippet's key starts a Test Payment through the checkout endpoints.

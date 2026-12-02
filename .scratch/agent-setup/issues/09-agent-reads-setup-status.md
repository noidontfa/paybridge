# 09: Agent reads the setup status

**What to build:** An agent reads a checklist of what is set up and what is missing, including the Test Gateway Connection status. See the [spec](../spec.md) (Permission list, Permission for gateway status).

**Blocked by:** 05 (Agent creates a Test Pricing Table), 06 (Agent creates a Test Publishable Key and gets the snippet), 07 (Agent creates a Test Webhook Endpoint)

**Status:** ready-for-agent

- [ ] Returns a checklist: which steps are done, which are missing, and what the developer should do next.
- [ ] Includes the read-only Test Gateway Connection status.
- [ ] Adds one new read-only Permission for Agent keys only. Its name is chosen here and recorded in the fixed list (spec open item 1).
- [ ] Integration test: the checklist matches the stored data, and the new Permission grants no other access.

# 10: MCP server

**What to build:** A package that exposes every agent operation as an MCP tool, configured with one Agent key and the API address. See the [spec](../spec.md) (MCP server).

**Blocked by:** 08 (Agent reads Payments, Refunds, Reviews and Webhook deliveries), 09 (Agent reads the setup status)

**Status:** ready-for-agent

- [ ] One tool per agent operation. Tool names and descriptions are written for an AI agent and say that the tool acts in Test Mode (spec open item 2).
- [ ] Contract test: the tool list equals the allowed operations. No tool exists for a refused operation, and no tool description mentions one.
- [ ] The key is sent only to the API, and is never logged or returned to the agent.
- [ ] Configuration needs only the key and the API address.

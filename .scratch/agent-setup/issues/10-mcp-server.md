# 10: MCP server

**What to build:** A package that exposes every agent operation as an MCP tool, configured with one Agent key and the API address. See the [spec](../spec.md) (MCP server).

**Blocked by:** 08 (Agent reads Payments, Refunds, Reviews and Webhook deliveries), 09 (Agent reads the setup status)

**Status:** ready-for-agent

- [x] One tool per agent operation. Tool names and descriptions are written for an AI agent and say that the tool acts in Test Mode (spec open item 2).
- [x] Contract test: the tool list equals the allowed operations. No tool exists for a refused operation, and no tool description mentions one.
- [x] The key is sent only to the API, and is never logged or returned to the agent.
- [x] Configuration needs only the key and the API address.

## Comments

- Package `apps/mcp-server` (`@paybridge/mcp-server`), stdio transport. Configuration is two environment variables, `PAYBRIDGE_AGENT_KEY` and `PAYBRIDGE_API_URL`. It is published to no registry: `pnpm --filter @paybridge/mcp-server build`, then an MCP host runs `node <repo>/apps/mcp-server/dist/main.js` (README, Quickstart, creation screen).
- 21 tools, one per route under `/api/agent` (spec open item 2): `get_test_setup_status`; `list_`, `create_`, `update_`, `archive_` for `test_pricing_plan(s)`; `list_`, `create_`, `update_`, `delete_` for `test_pricing_table(s)`; `get_test_checkout_snippet`; `list_`, `create_`, `revoke_` for `test_publishable_key(s)`; `list_`, `create_`, `delete_` for `test_webhook_endpoint(s)`; `list_test_payments`, `get_test_payment`, `list_test_reviews`, `list_test_webhook_deliveries`, `get_test_webhook_delivery`. No Refund tool: there is no Refund read (ticket 08).
- Inputs are checked for shape only (ids must be UUIDs since they go in the path; unknown arguments are refused, so a mistyped field cannot reset a value on update). The rules stay in the API, whose status, code, message and details are passed on. The update tools mirror the API: they replace every field, and their descriptions say to read from the list and send it back whole.
- "No tool description mentions a refused operation" is read as covering tool names, descriptions, argument descriptions and the server instructions. So "what it refuses" in a description covers only refusals of a tool's own input (no origins, a revoked key's snippet); operations agents are not offered are answered by the API's plain-language refusal, and `get_test_setup_status` passes on what needs a person in the Console.
- Key handling: kept in memory, sent only as the Bearer header to the configured address (redirects are not followed), removed from anything returned to the agent, never written to stdout or stderr; configuration errors do not repeat values. Plain `http` to a remote host is not refused.
- Contract tests: `apps/mcp-server/src/server.test.ts` (tool list, wording, a stand-in API) and `apps/api/test/mcp/agent-mcp-tools.int-spec.ts` (tools against the running API: one to one with the discovered agent routes, same fields, filters and choices as the API schemas, and a whole setup). A new agent route fails the latter until it has a tool. Route discovery moved to `test/setup/routes.ts`.
- Dependencies: `@modelcontextprotocol/sdk` 1.32.2 (exact; released 2026-10-23) and `zod` (the version the repo already uses; the SDK needs it for input schemas). `@paybridge/mcp-server` is a dev dependency of the API for the int test, so `apps/api/Dockerfile` copies its `package.json`; the Docker image was not built (the filtered frozen install was repeated outside Docker).
- Console (spec, Console; stories 19, 44): a new Agent key is shown with the build commands and a copyable MCP configuration; the Quickstart's "Connect your agent" step shows the same. The repository path is a placeholder (`/path/to/paybridge`) the developer replaces. The API address is `NEXT_PUBLIC_PAYBRIDGE_API_URL`, now set to `http://localhost:9999` in `apps/console/.env.development`; unset it is a visible placeholder. The API Keys and Quickstart screenshots were not regenerated (neither shows the new block).
- Verified by speaking JSON-RPC over stdio to the built server against a running API on a seeded throwaway database: all 21 tools called, key absent from stdout and stderr, clean exit when stdin closes.

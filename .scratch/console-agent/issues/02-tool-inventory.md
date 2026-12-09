# 02: Inventory of read surfaces and candidate tools

**Type:** research
**Status:** resolved
**Blocked by:** None

**Question:** Which read endpoints exist today (`/internal/*`, agent routes, public API), what filters and scopes each supports, and which questions from 01 cannot be answered by any of them?

Output: a table endpoint → candidate tool (name, inputs, output size, Organization/Mode scope), the gaps (e.g. aggregates, free-text search, Refund reads), and how the existing MCP server tools (`apps/mcp-server/src/tools.ts`) compare.

## Answer

**Key tool candidates (read-only, from `/internal`, called with the signed-in User's session):** `get_overview` (24h/7d/30d only), `list_payments` / `get_payment`, `list_reviews` / `get_review_summary`, `list_callbacks` / `get_callback`, `list_payment_events` / `get_payment_event`, `list_gateways` / `get_gateway_health`, `list_audit_log` (`/internal/status-transitions`), `list_webhook_deliveries` / `get_webhook_delivery`, `list|get_pricing_plans|tables`, plus a local `search_docs`. Lists share one convention: filters, `limit` 1..100 (default 20), opaque keyset cursor, `{ items, nextCursor }`. Organization and Mode always come from the principal (BFF sets `X-Mode` and `x-organization-id` from cookies), and roles are enforced by Permission. Operators hold `payments:view`, `pricing:view` and `webhook-deliveries:view`. Endpoints, keys, connections and Users need Organization Admin `*:manage`.

**Main gaps:**
- No aggregates beyond the fixed Overview and Review summary: no arbitrary date-range counts or group-bys, and no `total` on lists.
- `q` matches only a UUID exactly or the Upstream Reference by substring (ILIKE). Nothing searches Customer Reference, error text or bodies.
- Webhook deliveries have no `q` and no date filter. Callbacks, Payment Events, the audit log and Reviews have no date filter.
- Customer Reference is not returned by any read.
- There is no Refund read: the table exists but has no write path.
- The audit trail covers status transitions only. Config changes show only as `createdBy`/`updatedBy` columns.
- There is no docs API: about 20 MDX files live in the Console.
- Cross-resource joins are few. Raw gateway responses are unreadable.
- A Super Admin's "all Organizations" scope mixes Live and Test with no Organization or Mode field on items.
- `get_callback`, `get_payment` and delivery detail return unbounded or sensitive payloads.

**MCP comparison:**
- The MCP server has 21 tools (11 read) over `/api/agent`: Test Mode only, Agent key. Payments, Reviews and deliveries reuse the same use cases and query schemas as `/internal`, so their inputs match the Console candidates exactly.
- It lacks Overview, the Review summary, Callbacks, Payment Events, Gateways, the audit log and Live Mode. It also has 12 write tools.
- Shareable: the `AgentTool` data shape (zod input, request builder, effect hints), refusal and timeout handling, and the redacted agent views as "safe for a model" shapes.
- Better to derive the inputs from the API's query schemas: MCP hand-copies the status, reason and kind enums today.
- Not shareable: the credential and scope (ticket 03).

**Context:** branch `research/console-agent-tool-inventory`, file `research/console-agent-tool-inventory.md` (endpoint table with file and line citations, gap list, MCP comparison, open questions).

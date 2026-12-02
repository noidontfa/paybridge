# 02: Create, list and revoke Agent-kind API Keys in Test Mode

**What to build:** An Organization Admin creates an Agent-kind API Key in Test Mode from the Console. The full key appears once. The key list shows its kind, creator, last-used time and expiry date. See the [spec](../spec.md) (API Key kind, Console) and [ADR 0013](../../../docs/adr/0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md).

**Blocked by:** None (Test Mode tickets 01 to 09 are done)

**Status:** ready-for-agent

- [x] The creation screen offers Test Mode only, asks for a label, and shows the fixed Permission list read-only.
- [x] The full key is shown once with a copy button. Later views show only the label, kind, creator, last-used time and expiry date.
- [x] Each Agent key expires 90 days after creation, unless it is revoked first.
- [x] An Organization Admin can revoke an Agent key. An Operator cannot create or revoke one.
- [x] Integration tests: the kind is stored; creating a Live Agent key is refused; a Payments key still works as before.

## Comments

- Storage: `iam_api_keys` gains `kind` (`PAYMENTS` default, `AGENT`), `created_by_user_id/role/name` (nullable: old and seeded keys have none) and `expires_at` (null for Payments keys). A CHECK constraint keeps an Agent key in Test with a creator and an expiry.
- API: `POST /internal/api-keys` takes `{ label, kind? }`; the Mode is the Console's `X-Mode`. Agent kind in Live answers 422 `AGENT_KEY_TEST_MODE_ONLY`. List and create return `kind`, `createdBy` (a Super Admin shows as the platform, name withheld) and `expiresAt`. `GET /internal/api-keys/agent-permissions` serves the fixed list from `AGENT_KEY_PERMISSIONS` (`identity/domain/permissions.ts`), so the creation screen cannot drift from the code.
- Create and revoke are gated by `api-keys:manage` (Organization Admin and Super Admin, never Operator).
- Ticket 03: `AuthenticateApiKey` (public payments API) refuses every non-Payments key, so an Agent key authenticates nowhere yet. `expiresAt` is stored and shown but no authentication path reads it: the agent path must refuse an expired key.
- Ticket 09: add the gateway-status Permission to `AGENT_KEY_PERMISSIONS` (not to any Role), to `features/api-keys/utils/agent-permissions.ts` (description) and to the list in `mocks/api-keys.ts`; `agent-keys.int-spec.ts` asserts the exact list.
- Ticket 10: the ready-to-paste MCP configuration on the creation screen is not here (no MCP package yet).
- Spec story 45 (no ticket) is covered: `GET /internal/organizations` returns `apiKeys: { payments, agent }` per Organization (neither revoked nor expired, both Modes), shown in the Console's Organizations list.
- Docs: Settings reference, Platform and Concepts updated; the API Keys and Organizations screenshots regenerated. Quickstart (story 44) is untouched.

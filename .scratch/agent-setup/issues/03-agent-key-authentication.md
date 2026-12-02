# 03: Agent key authentication and access rules

**What to build:** An Agent key works only on the agent-facing routes, in Test Mode, for its own Organization. Every other route refuses it. The first operation is listing Test Pricing Plans. See the [spec](../spec.md) (API Key kind, Agent-facing surface) and [ADR 0013](../../../docs/adr/0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md).

**Blocked by:** 02 (Create, list and revoke Agent-kind API Keys in Test Mode)

**Status:** ready-for-agent

- [x] An Agent key is accepted on the agent-facing routes only. The Payments API, the operator routes and the checkout routes refuse it.
- [x] A revoked key, an expired key, or a key of a suspended Organization is refused on the next request.
- [x] The Organization and the Mode come from the key. No request field can change them.
- [x] Listing Test Pricing Plans returns only the key's own Organization's Test records.
- [x] Refusals use the existing error codes, with a plain-language message.

## Comments

- Adding an agent operation (tickets 04 to 09), all from `identity/port`: a controller in the owning module's `infrastructure/http/` marked `@AgentController('<resource>')` (served under `/api/agent/<resource>`), each route marked `@AgentEndpoint('<permission>')`, then the module's controller list. The permission is typed `AgentPermission`, so it must be in `AGENT_KEY_PERMISSIONS`. Use `@CurrentScope()` for the key's Organization and Test Mode and `@CurrentAgent()` for the `AgentActor` a write records; add the module's error mapping (`@MapCheckoutErrors()` etc.). Example: `checkout/infrastructure/http/agent-pricing-plans.controller.ts`; `pricingPlanView` is now exported for reuse.
- `GET /api/agent/pricing-plans` (`pricing:view`) answers `{ items }` as the Console's list does, archived plans included.
- Authentication: the principal resolver accepts only an Agent key under `/api/agent`, read from the database on every request (revoked, expired from `expiresAt` on, suspended Organization). Anything else there answers 401 `INVALID_API_KEY` with one plain message that names no cause. The guard refuses an Agent principal on a route without `@AgentEndpoint`, and any other caller on a route with it.
- Plain-language refusal (spec, Testing Decisions), for operations with no agent route: a catch-all (`identity/agent-refusal.module.ts`, imported last in `AppModule`) answers every other method and path under `/api/agent` with 403 `FORBIDDEN`, "An Agent key cannot do this. It can only set up Test Mode, ...", after authenticating the key. So API Keys, Users, Gateway Connections, Live, Copy to Live, deleting Test data, resolving a Review and creating a Refund need no code of their own; a ticket only tests the path. Consequence: a mistyped agent path also answers 403, not 404. Outside `/api/agent` nothing changed: those routes refuse an Agent key as they refuse an unknown key.
- `test/identity/agent-routes.int-spec.ts` walks every route: an agent route must be under `/api/agent`, name a Permission of the fixed list, be reached ahead of the catch-all (it is called with a real Agent key, random ids and an empty body, and must not answer 401 or 5xx) and refuse a Payments key; every other route must answer an Agent key as it answers an unknown one. `@Public()` routes, which read no credential, are listed there by name; a new agent operation needs no change to this file.
- Fixed on the way: routes match in any letter case but authentication goes by path, so a Payments key could call operator reads as `/Internal/...`. The guard now refuses (403 `FORBIDDEN`) a route that declares a User Permission when there is no User. Test in `permissions.int-spec.ts`.
- The existing per-key rate limit the spec mentions does not exist; none was added.


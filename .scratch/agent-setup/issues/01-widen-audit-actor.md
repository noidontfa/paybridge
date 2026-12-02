# 01: Widen the audit Actor

**What to build:** The shared audit Actor can name an Agent-kind API Key and its creator, next to a User with a Role. No behaviour changes. See the [spec](../spec.md) (Audit) and [ADR 0014](../../../docs/adr/0014-agent-changes-are-recorded-under-the-agent-key-and-its-creator.md).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The Actor type accepts an Agent key (its id and label) and that key's creator (a User id and Role).
- [x] Existing Actor values, a User with a Role and a Super Admin shown as the platform, are unchanged.
- [x] The change is additive: no existing row changes and no migration rewrites data.
- [x] The existing test suite passes unchanged.

## Comments

- Shape (`common/principal/actor.ts`): `Actor = UserActor | AgentActor`. `UserActor` is the old shape. `AgentActor` is `{ agentKey: { id, label }, createdBy: UserActor }`; the creator carries their name too, for the label. Helpers: `isAgentActor`, `userBehind`, `recordActor` / `actorFromRecord` (audit columns).
- `actorLabel` answers `Agent <label> (created by <name>)` for an Agent key, with a creating Super Admin shown as `Super Admin (PayBridge)`. Views keep their shape: `userId`, `role` and `name` are the creator's, `label` is the Agent string.
- Storage: migration `20261202110000_agent_actor_columns` adds nullable `*_api_key_id` and `*_api_key_label` to `chk_pricing_plans`, `chk_pricing_tables`, `wh_endpoints` (`updated_by_*`) and `iam_publishable_keys` (`created_by_*`, `updated_by_*`). The existing user columns hold the creator. A User's write sets the new columns back to null. No foreign key to the API Key table (ADR 0010).
- Secret rolls, manual Webhook sends and Review resolution take `UserActor`: no agent operation reaches them, and their tables have no Agent columns. `actorOf` / `callerOf` / `CurrentActor` still return a User only; ticket 03 builds the `AgentActor` from the authenticated Agent key.
- Tests: `test/identity/agent-actor.int-spec.ts` writes through the existing use cases (there is no agent route yet) and reads back through the Console's routes. Existing tests are unchanged; `actor.spec.ts` only gained cases.

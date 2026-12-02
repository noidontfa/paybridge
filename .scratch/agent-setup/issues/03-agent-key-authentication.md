# 03: Agent key authentication and access rules

**What to build:** An Agent key works only on the agent-facing routes, in Test Mode, for its own Organization. Every other route refuses it. The first operation is listing Test Pricing Plans. See the [spec](../spec.md) (API Key kind, Agent-facing surface) and [ADR 0013](../../../docs/adr/0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md).

**Blocked by:** 02 (Create, list and revoke Agent-kind API Keys in Test Mode)

**Status:** ready-for-agent

- [ ] An Agent key is accepted on the agent-facing routes only. The Payments API, the operator routes and the checkout routes refuse it.
- [ ] A revoked key, an expired key, or a key of a suspended Organization is refused on the next request.
- [ ] The Organization and the Mode come from the key. No request field can change them.
- [ ] Listing Test Pricing Plans returns only the key's own Organization's Test records.
- [ ] Refusals use the existing error codes, with a plain-language message.

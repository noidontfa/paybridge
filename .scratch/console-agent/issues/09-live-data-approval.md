# 09: Approval to send Live data to the model provider

**Type:** task
**Status:** resolved
**Blocked by:** None

**Question:** Before the Console Assistant reads Live Mode data, is PayBridge's OpenAI organization (or project) covered by zero data retention (or does it need an arrangement), and who in the business approves sending payment data and Customer References to the model provider?

**Reframed 2026-12-09:** the provider is now OpenAI, not Anthropic (the amendment on [04](04-runtime-and-provider.md), decided in [08](08-thin-agent-v0.md)). The Anthropic retention facts in 04 no longer apply. Requests already send `store: false`, which keeps no application state at OpenAI but does not by itself turn off abuse-monitoring retention.

HITL checklist (the approver and the account settings are only the human's to supply):

1. **OpenAI account:** which organization and project the `OPENAI_API_KEY` for `apps/console-agent` belongs to; whether a separate project is used for Live.
2. **Retention status:** in the OpenAI dashboard (organization settings, data controls) or with OpenAI sales: is the organization or project approved for zero data retention or Modified Abuse Monitoring? If not, default API abuse-monitoring logs are kept up to 30 days.
3. **Endpoint and feature eligibility:** confirm the endpoint the Vercel AI SDK uses for `gpt-6-luna` (Responses API) and the features we use (tools, reasoning) are ZDR-eligible; note anything that is not (e.g. reasoning items that need `store: true`).
4. **Data residency:** whether OpenAI processes and stores data in a region PayBridge accepts (Vietnamese customer data), and whether a regional project is needed.
5. **Approver:** a named person who decides which fields may leave PayBridge in Live Mode (amounts, Customer References, Provider References, failure reasons, Callback and webhook bodies, customer contact fields).
6. **Outcome:** record the decision and any conditions (Test-only until approved; redacted fields; ZDR required before Live).

Does not block v0 against the seeded fixture; it gates any Live release.

## Answer

**Not needed now (user's decision, 2026-12-09):** PayBridge is in development; there is no production and no real Live data. The Console Assistant runs against the seeded fixture and dev databases only, so nothing real reaches OpenAI. Requests keep `store: false`.

The checklist above becomes a condition on the first production release: before the Console Assistant reads real Live data, the OpenAI retention status (zero data retention or Modified Abuse Monitoring), data residency and a named approver for the fields that may leave PayBridge must be settled. It rides with the release and rollout fog on the map, which [07](07-versions-and-release-gates.md) already deferred until there is production.

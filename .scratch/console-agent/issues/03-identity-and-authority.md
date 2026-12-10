# 03: Whose authority the agent acts with

**Type:** grilling
**Status:** resolved
**Blocked by:** 01

**Question:** When the agent calls a tool, whose permissions apply, and how is Organization and Mode isolation guaranteed?

Options to weigh: the signed-in User's session through the BFF (agent can never see more than the person), a new principal kind, or reuse of the Agent-kind key (Test only, ADR 0013). Also: prompt injection through data the agent reads (Customer References, Callback bodies, webhook payloads), and how the audit log records agent reads. Also: whether tools return full operator views (NextAction, Provider References, raw Callback bodies, delivery response bodies) or the trimmed agent views (`agentPaymentView`, `agentDetailView`) to an external model (see the tool inventory answer in 02). Scope fixed by 01: all three Roles, one Organization and one Mode per conversation (a Super Admin too), and two write actions (resolve a Review, resend a Webhook delivery) that run only after the User clicks a confirm control. Also settle: how a confirmed write is executed under the User's authority so a model's output alone can never trigger it, and how the audit records "via Console Assistant". From 04: the loop runs in `apps/console-agent` behind the BFF, which forwards the User's bearer token, Organization and Mode; settle whether a new ADR extends ADR 0004 for that second upstream, and where a Proposed Change is kept between proposal and confirm (and for how long). Likely produces an ADR.

## Answer

Resolved by grilling with the user on 2026-12-09. Recorded as [ADR 0019: The Console Assistant acts with the User's own session](../../../docs/adr/0019-the-console-assistant-acts-with-the-users-own-session.md); new glossary term **Proposed Change**.

- **Authority:** no identity of its own. Every tool call reaches `/internal` with the asking User's access token, Organization and Mode; the BFF forwards them to `apps/console-agent` through `/api/bff/assistant/*` (extends ADR 0004). Why this differs from ADR 0013's rejection: the token never leaves our servers.
- **Scope:** Organization and Mode fixed server-side at conversation start; no tool takes either as input; switching ends the conversation; a Super Admin is bound to one Organization.
- **Writes:** the Console Assistant has no write tools. It produces a Proposed Change, which the browser renders as a card that re-reads the target's current state, locks when the target is no longer valid (closed Review, succeeded Webhook delivery), is single-click, and calls the existing `/internal` write route with the User's session through a dedicated BFF confirm route. The result goes back to the loop. No server-side store for Proposed Changes: they live in the conversation and its trace.
- **Audit:** the confirm route adds `x-via: console-assistant`; the API records it in a new nullable `via` column on `core_status_transitions` and `wh_delivery_attempts`. Actor stays the User (a Super Admin still shows as the platform). Reads are not audited; they are in the conversation trace.
- **Session:** `apps/console-agent` never stores or refreshes tokens; the BFF refreshes before each turn and each confirm; a 401 mid-turn ends the turn. A deactivated User loses the assistant within 5 minutes.
- **Data to the model:** Console Assistant views that drop NextAction, Provider References and credentials but keep each status change's actor and note (seed question 14 needs them). Free text from data is wrapped as untrusted; `prompt-injection` Eval Cases check the model ignores it. The real guards are the fixed scope and the absence of write tools.

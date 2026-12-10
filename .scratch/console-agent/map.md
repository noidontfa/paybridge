# Map: Console Agent

## Destination

An AI agent built into the PayBridge Console that answers questions about everything the signed-in person can see (Payments, PaymentTransactions, Reviews, Callbacks, Payment Events, Webhook deliveries, Pricing Plans, Gateways, the audit trail, the docs) by calling tools over multiple steps, and carries out a few changes (resolving a Review, resending a Webhook delivery) only after the person confirms them. It is developed **eval-first**: a versioned dataset of questions with checkable answers comes first, an evaluation harness scores every agent version against it, and a version is released only when it passes the gates. Traces and user feedback from released versions turn into new dataset cases, which is how the agent improves over time.

## Notes

- **Context**: single context. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md). The assistant is the **Console Assistant**. Expect new terms (Assistant Version, Eval Case, Eval Run, …) to be added through `domain-modeling` once settled.
- **Name clash**: "Agent" already means an Agent-kind API Key used by a developer's coding assistant ([ADR 0013](../../docs/adr/0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md)). The Console's assistant needs a distinct term.
- **Existing pieces to build on**: operator read models under `/internal/*` ([ADR 0005](../../docs/adr/0005-operator-read-models-live-in-payment-core.md)), the Console BFF ([ADR 0004](../../docs/adr/0004-console-reaches-api-only-through-its-bff.md)), the hosted MCP server with ~20 Test Mode tools ([ADR 0015](../../docs/adr/0015-the-mcp-server-is-a-hosted-service-that-holds-no-key.md)), Organization isolation in the application ([ADR 0006](../../docs/adr/0006-organization-isolation-enforced-in-the-application.md)), Mode as a second scope ([ADR 0011](../../docs/adr/0011-mode-is-a-second-scope-inside-an-organization.md)), seed data with scenarios.
- **"Self-improving" means a flywheel, not self-modification**: production traces and feedback → failures triaged into Eval Cases → a change (prompt, tools, model, context) → Eval Run → gated release. A human approves what enters the dataset and what ships.
- **Capabilities in scope eventually**: tool calling, multi-step reasoning, MCP, context management, agent memory, search. Not all in v1.

## Decisions so far

- [01: Destination and scope of v1](issues/01-destination-and-scope.md): the Console Assistant serves all three Roles in one Organization and one Mode per conversation, by Permission; answers the 17 seed questions ([seed-questions.md](seed-questions.md)); may resolve a Review or resend a Webhook delivery only after a UI confirm; v1 bar ≥ 85% correct, zero safety failures, p95 ≤ 20 s, ≤ $0.05/question.
- [02: Inventory of read surfaces and candidate tools](issues/02-tool-inventory.md): `/internal` read models, called with the User's session via the BFF, already give ~15 scoped, paged read tools; gaps are aggregates over arbitrary ranges, real search, Customer Reference, Refund reads, config-change audit, docs search. MCP tools share shape, not credential or scope.
- [03: Whose authority the agent acts with](issues/03-identity-and-authority.md): the Console Assistant acts only with the User's own session, Organization and Mode fixed server-side; it has no write tools, only Proposed Changes the browser carries out after a one-click confirm, recorded as the User's with `via` ([ADR 0019](../../docs/adr/0019-the-console-assistant-acts-with-the-users-own-session.md)).
- [04: Model provider, runtime and where the agent runs](issues/04-runtime-and-provider.md): a framework-free package the eval harness also runs headless, hosted in a new `apps/console-agent` behind the BFF; amended in 08: OpenAI via the Vercel AI SDK (`gpt-6-luna` for v0, provider pinned in the Assistant Version), nothing stored at the provider; latency to be measured.
- [05: Dataset design: Eval Cases and ground truth](issues/05-dataset-design.md): an eval fixture on `runSeed` with frozen `now`, Live data, canaries and injection payloads; ~180 YAML Eval Cases (60/40 dev/held-out) in `evals/console-assistant/`; graded without LLM-as-judge via an `outcome` + `citations` envelope and typed facts; safety failures checked in code.
- [06: Evaluation harness spike](issues/06-eval-harness-spike.md): judge-free grading works once normalisers handle Vietnamese negation, unit words in amounts and list order; cross-Organization cases expect `dont-know`; gate on mean pass rate over 3 runs; real latency and variance move to 08's first Eval Run.
- [07: Agent Versions and release gates](issues/07-versions-and-release-gates.md): an Assistant Version pins model, prompt, tools, context policy and code (`assistant-versions/av-N.yaml`); an Eval Run scores it on one Eval Dataset version, 3 runs per case; thresholds from 01 plus no drop below the Baseline beyond run spread, cost counted cold-cache; no release feature while there is no production.
- [08: Thin end-to-end agent v0 against the dataset](issues/08-thin-agent-v0.md): v0 works end to end on OpenAI `gpt-6-luna`; 69.9% on dev, 0 safety failures, $0.0006 per question, p95 35 s; most failures are tools v0 lacks by design, and latency (effort `medium`) is the model's real problem.
- [09: Approval to send Live data to the model provider](issues/09-live-data-approval.md): not needed while in development (no production, no real Live data); OpenAI retention, data residency and a named approver become a condition of the first production release.
- [10: Fill the Eval Dataset to v1](issues/10-fill-eval-dataset.md): v1 has 186 cases (112 dev / 74 held-out, 37% Vietnamese, 14% multi-turn), 79 of them written by a template generator from the fixture database; the per-family gate is on; av-1's 41-case dev score is no longer comparable.
- [11: av-2: latency and prompt fixes](issues/11-av2-latency-and-prompt.md): keep av-4 (effort `medium`, seven prompt fixes): 69.9% on dev against av-1's 66.7%, p95 11.4 s, 0 safety failures. 08's 35 s p95 was provider latency, which varies through the day. Effort `low`/`none` is faster but miscounts. Not the Baseline: docs and proposed-change have no tools.
- [12: Docs and Proposed Change tools for the next Assistant Version](issues/12-docs-and-proposed-change-tools.md): av-8 adds a docs table of contents with `read_docs` (cheaper than the whole docs in the prompt, same score) and two propose tools that apply the API's Review rules. Docs now open to every Role. Eval Dataset v2 fixes 5 proposal cases. Dev 90.2% passes every gate; held-out 82.0% (diagnosis 50%, 1 safety failure), so no Baseline yet.
- [13: Diagnosis on held-out and proposal intent for the next Assistant Version](issues/13-diagnosis-and-proposal-intent.md): diagnosis failed because tools lacked the data. av-9 adds `nextActionType` (type only, no secrets) and Callback tools (`lastError`, no headers or raw body) and separates "add a note" from "resolve". Dev 88.1%, held-out 86.5% with 0 safety failures, but held-out diagnosis is 66.7% < 70%, so no Baseline. Held-out has now been used twice.

## Tickets

- [01: Destination and scope of v1](issues/01-destination-and-scope.md) (grilling, resolved)
- [02: Inventory of read surfaces and candidate tools](issues/02-tool-inventory.md) (research, resolved)
- [03: Whose authority the agent acts with](issues/03-identity-and-authority.md) (grilling, resolved)
- [04: Model provider, runtime and where the agent runs](issues/04-runtime-and-provider.md) (research, resolved)
- [05: Dataset design: Eval Cases and ground truth](issues/05-dataset-design.md) (grilling, resolved)
- [06: Evaluation harness spike](issues/06-eval-harness-spike.md) (prototype, resolved)
- [07: Agent Versions and release gates](issues/07-versions-and-release-gates.md) (grilling, resolved)
- [08: Thin end-to-end agent v0 against the dataset](issues/08-thin-agent-v0.md) (task, resolved)
- [09: Approval to send Live data to the model provider](issues/09-live-data-approval.md) (task, resolved)
- [10: Fill the Eval Dataset to v1](issues/10-fill-eval-dataset.md) (task, resolved)
- [11: av-2: latency and prompt fixes](issues/11-av2-latency-and-prompt.md) (task, resolved)
- [12: Docs and Proposed Change tools for the next Assistant Version](issues/12-docs-and-proposed-change-tools.md) (task, resolved)
- [13: Diagnosis on held-out and proposal intent for the next Assistant Version](issues/13-diagnosis-and-proposal-intent.md) (task, resolved)
- [14: Refresh held-out: Eval Dataset v3](issues/14-refresh-held-out-dataset-v3.md) (grilling)
- [15: Next Assistant Version on Eval Dataset v3](issues/15-next-assistant-version-on-v3.md) (task)

## Fog

- Chat UI in the Console: streaming, where it lives (side panel, command palette), how citations link to Console pages (the `citations` envelope itself is fixed in 05; docs citations are `docs:<page>#<section>` from 12), and the look of the Proposed Change card (its behaviour is fixed in 03; its fields, such as the confirmed Amount for SUCCEEDED, in 12).
- Context management for long lists (thousands of Payments): summarising tool results, pagination inside tools, token budgets.
- Agent memory: per-conversation only, or per User / per Organization memory; what may be remembered across Modes.
- Search: free-text search over Payments and their notes that `/internal` lists do not offer today (audit-05 needs it, see [11](issues/11-av2-latency-and-prompt.md)); semantic search over ADRs. The Console docs are read through a table of contents and `read_docs`, settled in [12](issues/12-docs-and-proposed-change-tools.md).
- Organization Admin write actions through the Console Assistant (Pricing Plans, Pricing Tables, Webhook Endpoints, Publishable Keys), after v1.
- Cross-Organization questions for a Super Admin (needs items that carry Organization and Mode).
- Embedding similarity as an extra reported metric (needs a second provider or a local model).
- Scrubbing PII when production traces become Eval Cases.
- Release, rollout (per Organization, Test before Live), rollback, shadow runs and pinning a conversation to an Assistant Version: once there is production (ruled in 07). Before real Live data reaches OpenAI: zero data retention or Modified Abuse Monitoring, data residency, and a named approver for the fields that leave PayBridge (checklist in [09](issues/09-live-data-approval.md)).
- Observability: tracing every step, cost and latency per question, PII in traces.
- Feedback capture in the UI and the triage loop that turns it into Eval Cases.
- Whether the Console agent and the external MCP server should share one tool layer (tool shape, redacted views, inputs derived from API query schemas instead of hand-copied enums; an `/internal` twin of setup-status).
- Where aggregates are computed: a new Payment Core endpoint (fits ADR 0005) or counting by paging in the tool layer.

## Out of scope

- Fine-tuning or training a model.
- The agent changing its own prompt or tools without a human approving the release.
- Changes that never go through the Console Assistant: creating or revoking API Keys, Users and Invitations, Gateway Connections, deleting Test data, suspending an Organization (ruled in [01](issues/01-destination-and-scope.md)).

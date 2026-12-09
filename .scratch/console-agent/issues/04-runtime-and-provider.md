# 04: Model provider, runtime and where the agent runs

**Type:** research
**Status:** resolved
**Blocked by:** 01

**Question:** Which model and SDK, and which service hosts the agent loop?

Compare: Claude API tool use with our own loop, Claude Agent SDK, an MCP client to our own MCP server. Hosting: inside the Console BFF, a new `apps/console-agent` service, or the MCP server. Cover streaming to the browser, prompt caching, cost per question, data retention terms for payment data, and how the same loop runs headless for evals.

Constraints from 01: Live and Test data in v1, Vietnamese and English, p95 ≤ 20 s and mean cost ≤ $0.05 per question, and two confirmed write actions (the loop must pause for a UI confirm before executing them).

## Answer

**Runtime:** the Claude Messages API, with our own manual tool-use loop in TypeScript (`@anthropic-ai/sdk`). The Tool Runner docs recommend a manual loop for human-in-the-loop approval. Every feature we need is eligible for zero data retention (ZDR): Messages, prompt caching, thinking, strict tools and fine-grained tool streaming.

**Rejected:**
- **Claude Agent SDK:** it bundles the Claude Code binary as a subprocess, with file, Bash and web tools, local transcripts, and about 1 GiB RAM per agent.
- **Messages API MCP connector:** the tool server must be public, a User token goes to Anthropic, and it is not ZDR-eligible.
- **Our own MCP server as the tool source:** it is Test-only and uses an Agent key.

Share the tool layer as a package, not the MCP transport.

**Model:** `claude-sonnet-5-5` at `low` effort for v0. `claude-haiku-5-5` and `claude-opus-5-5` run as comparison arms in the first Eval Run. Estimates with warm caching assume a 7k-token cached prefix and a 60/30/10 mix of 3-, 6- and 10-call questions:

| Model | Mean cost per question | Mean with lean tool results (≤ 1k tokens) |
|---|---|---|
| Sonnet 5.5 | ~$0.050 | ~$0.033 |
| Opus 5.5 | ~$0.10 | ~$0.067 |
| Haiku 5.5 | ~$0.003 | ~$0.003 |

Tool-result size and step count drive both the $0.05 cost and the 20 s p95 more than the model does. Anthropic publishes no throughput figures, so latency needs measuring in 06.

**Hosting:** a new `apps/console-agent` service (NestJS, like `apps/realtime`), behind the BFF:
- The BFF forwards a new `/api/bff/assistant/*` prefix with the User's bearer token, Organization and Mode, and passes the SSE stream through. This needs a new ADR extending ADR 0004.
- The loop lives in a framework-free package (`runTurn(conversation, ports)`), so the eval harness runs it headless with the same code. In evals the confirm step is a policy that fails the run on any unconfirmed write.
- Hosting the loop in the BFF is acceptable for a quick v0 (08) because the package keeps a later move cheap. The MCP server is ruled out by ADR 0015.

**Confirmed writes stay outside the loop:**
- The model only calls `propose_*` tools. The loop ends the turn with a `confirmation_required` event.
- The UI confirm calls the existing sensitive routes (`/internal/payments/:id/review-resolution`, `/internal/webhook-deliveries/:id/resend`) as the User. It then posts the outcome back as the `tool_result`.

**Data:**
- By default the API does not retain prompts or outputs, except for Covered Models (Fable/Mythos: 30 days). Flagged content may be kept up to 2 years even under ZDR.
- Legacy ZDR is per Anthropic organization, through sales.
- Keep Live data on ZDR-eligible features only. No MCP connector, Batch for the loop, Files API, code execution or message threads.
- Tool views drop raw bodies and emails. Customer References are wrapped as data.

**Context:** branch `research/console-agent-runtime`, file `research/console-agent-runtime.md`. It has the cited facts, the option comparison, the token assumptions and cost table, a retention eligibility list, the recommendation and trade-offs, and the new questions.

**Amended by [08](08-thin-agent-v0.md) (2026-12-09, user's decision):** the model provider is OpenAI, not the Claude API. The loop is no longer hand-written on the Messages API: it is the Vercel AI SDK's (`ai` 7, `generateText` with tools and `stopWhen`), with the `@ai-sdk/openai` provider, so a provider is one line of the Assistant Version (`model.provider`, `model.id`). v0 model: `gpt-6-luna` ($0.10 / $0.01 cached / $0.50 per 1M tokens), reasoning effort `medium`. Requests send `store: false` so nothing is kept at the provider. Still a framework-free package the harness runs headless; still hosted in `apps/console-agent` behind the BFF.

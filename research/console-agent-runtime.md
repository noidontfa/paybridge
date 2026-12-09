# Console Assistant: model, SDK and where the agent loop runs

Research for `.scratch/console-agent/issues/04-runtime-and-provider.md` (map: Console Agent). Constraints come from ticket 01: Live and Test data, Vietnamese and English, p95 ≤ 20 s, mean ≤ $0.05 per question, and two writes (resolve a Review, resend a Webhook delivery) that run only after a UI confirm. Repo claims cite code at commit `5321140` (main). Anthropic facts come from the docs as fetched on 2026-12-09. Sections 1–6 are facts and estimates, each labelled. Section 7 is the recommendation.

## 1. What exists in the repo

- **Stack.** TypeScript everywhere. Node ≥ 26, pnpm, Turborepo (`package.json`). Console is Next.js 16 (`apps/console/package.json`). API and realtime are NestJS 12 (`apps/api/package.json`, `apps/realtime/package.json`). The MCP server uses `@modelcontextprotocol/server` 2.4.0, and `@modelcontextprotocol/client` 2.4.0 already appears as a devDependency (`apps/mcp-server/package.json`). No package depends on `@anthropic-ai/sdk` yet.
- **Deployment.** Each app is a Docker image deployed to Kubernetes by Terraform, one file per app (`infrastructure/environments/{dev,prd}/{api,console,realtime}.tf`). The MCP server has no Terraform file in either environment.
- **Precedent for a separate long-lived-connection service.** `apps/realtime` is its own NestJS service. It verifies Users' JWTs against the API's JWKS over the cluster network (`infrastructure/environments/prd/realtime.tf`, `API_JWKS_URL`), which follows ADR 0008's "a future service verifies tokens on its own".
- **BFF.** The browser reaches the API only through `apps/console/src/server/bff-proxy.ts` (ADR 0004). The BFF forwards only `/internal/*` and only GET, HEAD, POST and DELETE (L36-37, L80-82). It turns the httpOnly access cookie into a bearer token and refreshes it once (L84-103). It sets `x-organization-id` and `X-Mode` from cookies, never from the browser (L105-118). It already streams upstream bodies through (`new Response(upstream.body, …)`, L142).
- **Tokens.** The access JWT lives 5 minutes. Sensitive writes re-check the User in the database (ADR 0008). Both v1 writes are already "sensitive" routes:
  - `POST /internal/payments/:paymentId/review-resolution` with `@RequireSensitivePermission('reviews:resolve')` (`apps/api/src/payment-core/infrastructure/http/review-resolution.controller.ts` L47-54).
  - `POST /internal/webhook-deliveries/:id/resend` with `@RequireSensitivePermission('webhook-deliveries:resend')` (`apps/api/src/webhooks/infrastructure/http/webhook-deliveries.controller.ts` L128, L159-173).
- **MCP server (ADR 0015).** It holds no key and no session, serves Test Mode only, and calls `/api/agent` with an Agent key. It refuses requests that carry an `Origin` header. Its `AgentTool` shape is zod input + request builder + effect (`apps/mcp-server/src/tools.ts` L13-37).
- **Payload sizes (ticket 02).** A list item is about 300–400 B, so 20 items are about 7 KB, or roughly 1.75k tokens. `get_callback` and `get_payment` can be unbounded. Checkout sessions store `customerReference` and `customerEmail` (`apps/api/prisma/schema.prisma` L675, L689).

## 2. Models and prices (facts)

Source: https://platform.claude.com/docs/en/about-claude/pricing and https://platform.claude.com/docs/en/about-claude/models/overview

| Model id | Input | 5m cache write | 1h cache write | Cache read | Output | Comparative latency |
|---|---|---|---|---|---|---|
| `claude-opus-5-5` | $4 | $5 | $8 | $0.20 | $20 | Moderate |
| `claude-sonnet-5-5` | $2 | $2.50 | $4 | $0.10 | $10 | Fast |
| `claude-haiku-5-5` (prompt ≤ 100k) | $0.10 | $0.125 | $0.20 | $0.01 | $0.50 | Fastest |

All prices are per million tokens.

- **Tool-use system prompt:** 286 tokens on all three models with `tool_choice` `auto` (pricing page, tool-use table).
- **Forced tool choice:** `tool_choice` `any` and `tool` return 400 on Opus 5.5 and Sonnet 5.5. Use `auto` with `strict: true` instead (claude-api skill, model notes).
- **Thinking on Opus 5.5:** always on, and `disabled` returns 400. Effort defaults to `medium`.
- **Thinking on Sonnet 5.5:** on by default. `{type:"between_tools"}` turns off up-front thinking, at effort `high` or below (https://platform.claude.com/docs/en/build-with-claude/thinking).
- **Thinking display:** defaults to `"omitted"`, which gives a faster time to first text token. `display: "updates"` (beta) returns short progress notes between tool calls (same page).
- **Fable 5.2 / Mythos:** Covered Models that need 30-day retention (§5). Out of scope here.

## 3. The three runtime options (facts)

### (a) Claude Messages API with tool use and our own loop (`@anthropic-ai/sdk`)

- Two forms: the SDK's Tool Runner (`client.beta.messages.toolRunner`) or a manual `while (stop_reason === "tool_use")` loop. The docs say: "When you need human-in-the-loop approval, custom logging, or conditional execution, use the manual loop" (https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-runner).
- **Streaming:** SSE events from `client.messages.stream()` (https://platform.claude.com/docs/en/build-with-claude/streaming). `eager_input_streaming: true` on a tool streams its input as it is generated. The client must then validate the parsed input before running the tool (claude-api skill, tool-use concepts).
- **Pausing for a confirm:** the loop simply does not execute a write `tool_use`. It saves the transcript, ends the turn, and resumes later by appending a `tool_result`.
  - Transcripts must be replayed append-only and with thinking blocks unchanged, because Opus 5.5 and Sonnet 5.5 run the preserved-thinking history-editing check (claude-api skill, model notes).
  - The pause holds no process, socket or token.
- **Every feature needed is ZDR-eligible:** Messages API, prompt caching, thinking, effort, fine-grained tool streaming, structured outputs / strict tools ("qualified": the schema is cached up to 24 h), context editing, compaction and mid-conversation system messages (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility).

### (b) Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`)

- It is "a library that runs the Claude Code binary", with built-in Read/Write/Edit/Bash/web tools, sessions, and skills loaded from `.claude/` (https://code.claude.com/docs/en/agent-sdk/overview).
- **Hosting:** the app "spawns a claude CLI subprocess over stdio inside the container". Agent state lives on the container filesystem and is lost on restart unless a `SessionStore` is configured. The suggested starting size is "1 GiB RAM, 5 GiB disk, and 1 CPU per agent" (https://code.claude.com/docs/en/agent-sdk/hosting).
- **Pausing for a confirm:** the `canUseTool` callback "pauses execution until you return a response" and "can stay pending indefinitely". For long waits, a `PreToolUse` hook returns `defer` so the process can exit and resume from the persisted session (https://code.claude.com/docs/en/agent-sdk/user-input).
- **Permission flow:** tools on the allow list, or in `bypassPermissions` / `acceptEdits` mode, never reach `canUseTool` (https://code.claude.com/docs/en/agent-sdk/permissions).
- **Streaming:** `includePartialMessages: true` yields raw `stream_event`s (https://code.claude.com/docs/en/agent-sdk/streaming-output).
- **ZDR:** "Claude Code with API keys" from a Commercial org is covered by Legacy ZDR. Metrics-logging data is exempt (retention page, "What Legacy ZDR covers").

### (c) An MCP client talking to our own MCP server

- **(c1) The Messages API MCP connector** (`mcp_servers` + `mcp_toolset`, beta `mcp-client-2025-11-20`).
  - Anthropic's servers call the MCP server, so it "must be publicly exposed through HTTP". Only tool calls are supported.
  - Auth is an `authorization_token` sent in the request.
  - It is not ZDR-eligible: "Data exchanged with MCP servers, including tool definitions and execution results, is retained according to Anthropic's standard data retention policy" (https://platform.claude.com/docs/en/agents-and-tools/mcp-connector, Limitations and Data retention).
- **(c2) Our loop as an MCP client** (`@modelcontextprotocol/client`). It lists the MCP server's tools and passes them to the Messages API as ordinary tools. This is option (a) plus one network hop and a protocol layer.
- **What the MCP server can reach today:** Test Mode only, through an Agent key on `/api/agent` (ADR 0013/0015). It has no Live Mode, no User session, and none of Overview, Callbacks, Payment Events, Gateways or the audit log (ticket 02).

## 4. Hosting options (facts from the repo, then consequences)

| | Console BFF (Next.js Route Handler) | New `apps/console-agent` service | MCP server |
|---|---|---|---|
| User session | Already holds the cookies, refreshes, and sets Organization/Mode headers (`bff-proxy.ts` L84-118) | BFF must forward the bearer token plus `x-organization-id`/`X-Mode`, as it does to the API. The service can verify via JWKS like `apps/realtime` | Has none, by design (ADR 0015) |
| Anthropic API key | Would sit in the Console process | Isolated in one service's secret | Contradicts "holds no key" (ADR 0015) |
| Fits existing ADRs | ADR 0004 frames the BFF as a path-preserving proxy for `/internal` only. A loop there is new behaviour inside it | Needs a new ADR plus a Terraform file like `realtime.tf` | Would make it a Live-data, session-holding LLM host. Needs ADR 0015 reversed |
| Streaming to the browser | Route Handler returns an SSE `ReadableStream` | Service streams SSE; the BFF passes `upstream.body` through, which it already does (L142), on a new forwarded prefix | n/a |
| Scaling | Coupled to Console pods | Independent. Long-lived streaming requests sit away from page rendering | n/a |
| Mock mode | MSW intercepts the BFF's outbound calls (ADR 0004). A mocked model is also needed | Same, in its own tests | n/a |

## 5. Data retention and payment data (facts)

Source: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention

- **Default:** "Conversation content (your prompts and Claude's outputs) is not retained by default; the exception is Covered Models, which require 30-day retention." Retained data "is never used for model training without your express permission."
- **Legacy ZDR:** under a Legacy ZDR arrangement, Anthropic "does not store customer prompts or responses at rest after the API response is returned". It is enabled per Anthropic organization through sales, and it is not inherited by other organizations under the same account.
- **Exceptions to ZDR:** even under ZDR or HIPAA, data flagged by trust-and-safety systems "may retain inputs and outputs for up to 2 years", and data may be kept where the law requires.
- **Not ZDR-eligible:**
  - MCP connector
  - Batch API (29-day retention)
  - Files API
  - code execution and programmatic tool calling (up to 30 days)
  - web search/fetch `_20260209`+ with dynamic filtering, unless `allowed_callers: ["direct"]`
  - message threads
  - hosted Managed Agents
  - Agent Skills
  - user profiles
- **Prompt caching under ZDR:** eligible. "KV cache representations and cryptographic hashes are held in memory for the cache TTL."
- **Covered Models:** Fable 5.x and Mythos 5.x require 30-day retention. Under ZDR they return `400 invalid_request_error` unless Anthropic authorizes them.
- **Data residency:** `inference_geo` takes `"global"` (default) or `"us"`. `"us"` costs 1.1× on every token category. No other region is documented (https://platform.claude.com/docs/en/manage-claude/data-residency, pricing page).
- **ZDR orgs cannot call the API from a browser** (CORS refused). This does not matter here: every design above calls it server-side.
- **What would be sent:** Payment amounts and statuses, Upstream References, Customer References (once a read exists; ticket 02), Review notes, Webhook delivery metadata, and, unless tool views drop them, raw Callback bodies and gateway errors. `customerEmail` exists next to `customerReference` in checkout sessions (schema L675-689).
- **Prompt-injection surface:** Customer Reference, Upstream Reference and Webhook/Callback bodies are written by Organizations or Customers. Ticket 01 already requires refusing "instructions found inside data".

## 6. Cost and latency estimates (estimates, not measurements)

### Token assumptions

- **Stable prefix ≈ 7,000 tokens:** about 17 tool definitions (~4k, from the ticket 02 list), the 286-token tool system prompt, and a system prompt of ~2.5k (role, refusal rules, glossary terms, bilingual rule).
- **The prefix is cacheable.** It is far above the 512-token minimum for Opus 5.5, Sonnet 5.5 and Haiku 5.5 (https://platform.claude.com/docs/en/build-with-claude/prompt-caching, Cache limitations).
- **The prefix must be byte-identical across Organizations and Users.** Organization, Mode, Role, locale and date go after the breakpoint, in the first user turn or a mid-conversation system message. The tool list must be deterministic; at most one variant per Role.
- **Caching mode:** automatic caching with the 5-minute TTL. Each call reads everything already seen and writes the new tail at 1.25×.
- **Question mix:** 60% lookup/list (3 model calls), 30% aggregation/diagnosis (6 calls), 10% heavy tail (10 calls).
- **Baseline tool results:** 1.5k / 2.5k / 3k tokens per result, which matches ticket 02's "20 items ≈ 7 KB".
- **Lean tool results:** results projected to ≤ 1k tokens, and aggregates in one call (5 and 8 calls instead of 6 and 10).
- **Output tokens include thinking:** 300–400 per tool step and 500–1,200 for the final answer, at `low` effort.
- **Vietnamese** probably tokenizes denser than English; this is unmeasured. Check with `count_tokens`.
- Each call reads the cached prefix plus history at the cache-read price, writes the newly appended tokens at the 5-minute write price, and pays output at the output price.

### Cost per question (warm cache)

| Model | Lookup | Diagnosis | Heavy | **Mean (baseline)** | **Mean (lean)** |
|---|---|---|---|---|---|
| `claude-opus-5-5` | $0.046 | $0.147 | $0.290 | **$0.101** | **$0.067** |
| `claude-sonnet-5-5` | $0.023 | $0.073 | $0.145 | **$0.050** | **$0.033** |
| `claude-haiku-5-5` | $0.001 | $0.004 | $0.008 | **$0.003** | **$0.002** |

- **Cold prefix** (first question after 5 idle minutes for the whole deployment): adds about 7k × (write − read). That is +$0.017 on Sonnet 5.5 and +$0.034 on Opus 5.5. With steady traffic from many Organizations the shared prefix stays warm. A 1-hour TTL write costs 2× input.
- **Where Sonnet's cost goes:** in the diagnosis case it is cache writes of new tool results ($0.037) and output ($0.029). Cache reads are small ($0.007). **The size of tool results is the biggest cost lever**, more than the choice of model between Sonnet and Opus.
- **Result:** Opus 5.5 does not meet the $0.05 mean even with lean tools. Sonnet 5.5 meets it only with lean tool results. Haiku 5.5 is far below the budget; its quality is unknown.

### Latency

The docs give only comparative labels (Fast for Sonnet, Moderate for Opus) and no tokens/s. So the following is a formula, not a figure:

p95 ≈ Σ over calls (time to first token + output tokens / throughput) + Σ tool latency.

- 6 sequential calls fit in 20 s only if each call averages under ~3 s including the tool call.
- Levers, in order:
  - fewer steps: aggregate tools, parallel tool calls in one turn
  - lower effort, or `between_tools` on Sonnet 5.5
  - `display: "omitted"` thinking, for faster first text
  - short tool results, which also give a smaller time to first token
- Fast mode exists on Opus 5.5 at $8 / $40 and does not fit the cost budget.
- Measure in ticket 06 against the seed dataset.

## 7. Recommendation and trade-offs (opinion)

**Recommendation**

1. **Runtime: option (a), the Messages API with our own manual loop, in TypeScript on `@anthropic-ai/sdk`.**
   - Write the loop as a framework-free package (say `packages/console-assistant`): prompts, tool definitions, and `runTurn(conversation, ports)`. The ports are the model client, the tool transport (`/internal` with a bearer token) and a clock.
   - Use streaming, `strict: true` tools, and `eager_input_streaming` with schema validation.
   - Use `cache_control` on a frozen, deterministic prefix, with Organization, Mode, Role and locale after it.
   - Use `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) for classifier refusals.
   - Do not use the MCP connector, Batch for the loop, code execution, message threads, or web tools with dynamic filtering.
2. **Model: `claude-sonnet-5-5` at `low` effort as the v0 default.** Run `claude-haiku-5-5` and `claude-opus-5-5` (low effort) as comparison arms in the first Eval Run. Opus is the quality ceiling. Only Sonnet or Haiku can meet ≤ $0.05 on the estimates above.
3. **Hosting: a new `apps/console-agent` service** (NestJS, like `apps/realtime`).
   - The browser calls the BFF on a new forwarded prefix (say `/api/bff/assistant/*`). The BFF adds the bearer token, Organization and Mode exactly as for `/internal`, and passes the SSE body through.
   - The service calls `/internal` over the cluster network with that bearer token. It holds the Anthropic key and nothing else secret.
   - Record this in a new ADR that extends ADR 0004's BFF to a second upstream.
4. **Writes stay outside the loop.**
   - The model gets *proposal* tools (`propose_resolve_review`, `propose_resend_delivery`). The loop never executes them. It ends the turn with a `confirmation_required` event (target, change, drafted note).
   - The UI's confirm control calls the existing sensitive BFF routes (`…/review-resolution`, `…/webhook-deliveries/:id/resend`) as the User.
   - The UI then posts the outcome (done / declined / refused) back, and the loop appends it as the `tool_result` and continues.
   - The agent service then holds no write capability at all. "No write without a UI confirm" becomes structural, not a prompt rule, and ADR 0008's database check runs unchanged.
5. **Evals run the same package headless.**
   - A CLI in the eval harness runs `runTurn` with the real model client.
   - The tool transport points at a seeded API with an eval User's token (or recorded fixtures for fast tests).
   - The confirm port is a policy (auto-decline, or auto-approve against Test data). It fails the run if any write happens without a recorded confirm.
   - Eval data is seed/Test data, so the Batch API's 50% discount can be used for LLM-judge grading calls, but not for the multi-step loop.
6. **Data handling.**
   - Before sending Live data, confirm Anthropic's commercial retention terms for the org, or request Legacy ZDR. Use a dedicated Anthropic workspace for the Console Assistant.
   - Keep `inference_geo` global unless a residency requirement appears.
   - Tool views drop raw Callback bodies, emails and secrets.
   - Customer Reference is sent only as a value the User could already see. It is wrapped as data, never as instructions.

**Trade-offs**

- **(a) vs (b) Agent SDK.**
  - (b) gives a ready loop, `canUseTool` and session storage.
  - But it ships a coding agent's built-in file, Bash and web tools that we would have to turn off, and a subprocess plus disk per session (~1 GiB RAM suggested), with local transcripts to secure.
  - Its approval model pauses a live process or needs the `defer` hook machinery.
  - It is overkill for a read-mostly tool user with two confirmed writes. (a) is less code than it sounds, because the loop is about 100 lines and everything else (tools, prompts, evals) is needed either way.
- **(a) vs (c).**
  - (c1) needs the tool server reachable from the internet with a User token handed to Anthropic, and it is not ZDR-eligible: wrong for Live payment data.
  - (c2) adds a hop, and the MCP server's credential and scope (Test-only Agent key) is the wrong one (ticket 02).
  - Share the *tool layer* (the `AgentTool` shape and redacted views) as a package instead of sharing the transport.
- **Service vs BFF.**
  - The BFF is the fastest path to a v0: no new deploy, and the session is already there. It is acceptable for ticket 08 if speed matters, provided the loop is the package above, so that moving it later is a hosting change only.
  - The cost of the BFF is the Anthropic key and long streaming requests inside the Console process, and a proxy turned into an application, against ADR 0004's intent.
  - The cost of the new service is one more deploy, a Terraform file, token forwarding and an ADR.
- **Sonnet vs Opus.**
  - Opus 5.5 is likely better at multi-step diagnosis but is about 2× the cost per token. It fits the budget only if the budget moves.
  - Sonnet at `low` effort may miss on the hardest families (≥ 70% per family).
  - Per-message effort (beta, Sonnet/Opus 5.5) can raise effort for a hard turn without breaking the cache.
- **Cost and latency targets depend more on tool design** (aggregates, projections, page size) than on runtime choice. If aggregates are not added (ticket 02 gap), the diagnosis family is the risk for both $0.05 and p95 20 s.

## 8. New questions surfaced

1. Where is conversation state stored between a proposal and its confirm, and for how long? Options: Redis with a TTL in the new service, or a table in an API module.
2. Does the BFF forward the "via Console Assistant" marker on the confirmed write (a header the API records), or does the API not distinguish it? (Ticket 03.)
3. Does PayBridge's Anthropic organization have, or need, a Legacy ZDR arrangement before Live data is sent? Who signs off on sending Customer References? (Policy owner, not engineering.)
4. Should the per-question budget be measured per completed answer, including clarifications and retries, and is a 5-minute idle cold prefix acceptable at low traffic, or should the prefix use the 1-hour TTL?
5. Does the shared tool layer become `packages/agent-tools`, used by both the MCP server and the Console Assistant, with inputs derived from the API query schemas? This overlaps a fog item on the map.

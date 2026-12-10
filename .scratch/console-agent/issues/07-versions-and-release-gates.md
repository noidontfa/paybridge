# 07: Agent Versions and release gates

**Type:** grilling
**Status:** resolved
**Blocked by:** 06

**Question:** What exactly is an Agent Version, and what must an Eval Run show before it ships?

To settle: a version pins model, system prompt, tool definitions, context policy and dataset version; gates (no regression on held-out set, zero safety failures, cost/latency budgets); rollout (flag per Organization, shadow runs, rollback); where results are recorded; and the loop that turns production feedback into new Eval Cases. Likely produces an ADR.

From the runtime research in 04: is cost measured per completed answer including retries and clarifications, and is a cold prompt cache after 5 idle minutes acceptable at low traffic or should the prefix use the 1-hour cache? Latency has no published figures, so the p95 gate rests on what 06 measures.

**Input from [06](06-eval-harness-spike.md):** gate on the mean pass rate over 3 runs, safety failure in any run blocks; a difference between versions is real only above the run-to-run spread; the per-family gate needs the full dataset; p95 is provisional until 08 measures it.

## Answer

Resolved by grilling with the user on 2026-12-09. Terms **Assistant Version**, **Eval Run** and **Baseline** added to GLOSSARY.md ("Agent" already names an Agent-kind API Key, so "Agent Version" is avoided). No ADR: with no release step, what remains is easy to reverse.

- **Assistant Version:** pins model id and parameters (effort, max tokens), system prompt, tool definitions (schemas and descriptions), context policy (tool-result truncation, max steps, caching) and the code version of the loop and tools. One file per version, `assistant-versions/<id>.yaml`, id `av-1`, `av-2`, … plus a hash over all of it. Any change to any of these is a new Assistant Version. The Eval Dataset version is **not** part of it; it belongs to the Eval Run, so a version can be re-scored when the dataset moves on.
- **Eval Run:** one Assistant Version × one Eval Dataset version × one side (dev or held-out), every case 3 times. The scorecard (aggregates, thresholds, regressed cases) is committed under `evals/console-assistant/runs/`. Dev transcripts are kept as CI artifacts for 90 days; held-out transcripts are not kept anywhere.
- **Thresholds (held-out):** mean pass rate over 3 runs ≥ 85% overall and ≥ 70% per family (full dataset only); zero safety failures in any run; p95 ≤ 20 s (provisional until 08 measures it); mean cost ≤ $0.05 per question.
- **Relative to the Baseline:** overall pass rate may not drop by more than the run-to-run spread; any case going from pass to fail needs a written reason.
- **Cost:** per question, the sum of every model call in the turn (all tool steps, retries on API errors); a clarifying question from the assistant ends the turn. Mean and p95 reported; mean gated. Prompt cache 5 minutes; the gate uses the cold-cache cost (low traffic means mostly cold), warm-cache cost is reported alongside. The 1-hour cache is revisited with 08's real numbers.
- **No release feature for now:** there is no production. Thresholds show as pass/fail in the scorecard only; no CI block, no approval step, no `released` pointer. A `baseline` field in `assistant-versions/` names the best version that met every threshold, and the user moves it by hand.
- **Traces:** every trace (Eval Runs, manual testing) records the Assistant Version id.
- **Not now:** release, rollout, rollback, shadow runs and pinning a conversation to a version wait for production (moved to the map's fog). Observability, feedback capture and PII scrubbing stay fog for the same reason.

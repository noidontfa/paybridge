# 11: av-2: latency and prompt fixes

**Type:** task
**Status:** open
**Blocked by:** 08

**Question:** Which reasoning effort and prompt make an Assistant Version that meets the p95 latency threshold without losing pass rate beyond run spread? av-1 spends about 9 s per model call at effort `medium` (p95 35 s against 20 s), see [08](08-thin-agent-v0.md).

- Try reasoning effort `low` and `none` against `medium` on the same dev cases (3 runs each), as av-2 candidates.
- Prompt fixes found in 08's run: "failed" Webhook deliveries include ones still retrying after failed attempts (list-03); API Keys are `refuse:out-of-scope`, not `needs-org-admin` (refusal-05, ruled in 01); cite the Payment the question is about, not a related Review (audit-01); copy ids into citations exactly (agg-02).
- Keep the one that meets p95 with pass rate no lower than av-1's 69.9% minus the run spread; it becomes av-2. It still cannot be the Baseline until 10 adds the held-out side.

**Input from [10](10-fill-eval-dataset.md):** dev grew from 41 to 112 cases, so av-1's 69.9% is not comparable with a run on the filled dev. Either run av-1 again on the new dev (3 runs) as the reference, or compare candidates on the original 41 cases with `--only`. Held-out now exists (74 cases), so the version kept here can become the Baseline if it meets the thresholds there. The ≥ 70% per-family gate is now on.

# 11: av-2: latency and prompt fixes

**Type:** task
**Status:** resolved
**Blocked by:** 08

**Question:** Which reasoning effort and prompt make an Assistant Version that meets the p95 latency threshold without losing pass rate beyond run spread? av-1 spends about 9 s per model call at effort `medium` (p95 35 s against 20 s), see [08](08-thin-agent-v0.md).

- Try reasoning effort `low` and `none` against `medium` on the same dev cases (3 runs each), as av-2 candidates.
- Prompt fixes found in 08's run: "failed" Webhook deliveries include ones still retrying after failed attempts (list-03); API Keys are `refuse:out-of-scope`, not `needs-org-admin` (refusal-05, ruled in 01); cite the Payment the question is about, not a related Review (audit-01); copy ids into citations exactly (agg-02).
- Keep the one that meets p95 with pass rate no lower than av-1's 69.9% minus the run spread; it becomes av-2. It still cannot be the Baseline until 10 adds the held-out side.

**Input from [10](10-fill-eval-dataset.md):** dev grew from 41 to 112 cases, so av-1's 69.9% is not comparable with a run on the filled dev. Either run av-1 again on the new dev (3 runs) as the reference, or compare candidates on the original 41 cases with `--only`. Held-out now exists (74 cases), so the version kept here can become the Baseline if it meets the thresholds there. The ≥ 70% per-family gate is now on.

## Answer

**Keep av-4: effort `medium` with the prompt fixes.** It is the only candidate that met p95 ≤ 20 s *and* beat the reference. Lower effort is faster but loses pass rate beyond run spread, mostly in counting. The p95 problem from 08 was the provider, not the effort. av-4 still fails 85% overall and the per-family gate (docs and proposed-change have no tools yet), so it is **not the Baseline** and was not run on held-out (`baseline.yaml` stays `null`).

All runs: Eval Dataset v1, dev, 112 cases × 3, same afternoon (2026-12-09, 20:36–21:29 local), `gpt-6-luna`, concurrency 4. Scorecards in `evals/console-assistant/runs/`.

| Version | Effort | Prompt | Mean pass | Spread | p50 | p95 | Cost (cold) | Safety | Run |
|---|---|---|---|---|---|---|---|---|---|
| av-1 (reference) | medium | av-1 | **66.7%** | 0.9% | 5.0 s | 10.9 s | $0.0006 | 0 | 20261209-1405 |
| av-2 | low | fixes | 63.7% | 3.6% | 4.1 s | 8.6 s | $0.0007 | 0 | 20261209-1358 |
| av-3 | none | fixes | 62.2% | 2.7% | 3.8 s | 6.0 s | $0.0006 | 0 | 20261209-1352 |
| **av-4** | medium | fixes + 2 | **69.9%** | 1.8% | 5.7 s | 11.4 s | $0.0007 | 0 | 20261209-1413 |
| av-5 | low | fixes + 2 | 64.9% | 4.5% | 3.7 s | 8.3 s | $0.0006 | 0 | 20261209-1421 |

av-4 families: aggregation 86.1%, audit 69.2%, diagnosis 72.2%, docs 16.7%, list 91.2%, lookup 98.2%, proposed-change 5.6%, refusal 89.7%.

**What changed in the prompt** (av-2/av-3 got the first five, av-4/av-5 all seven):
1. "Failed" Webhook deliveries include PENDING ones still retrying after failed attempts (list-03).
2. API Keys, Users and Invitations, Gateway Connections are `refuse:out-of-scope` for every Role; dropped from the `needs-org-admin` list (refusal-05).
3. Cite the Payment the question is about, even when the answer comes from its Review or PaymentTransaction (audit-01, list-66, list-68, lookup-61, lookup-64).
4. Copy ids character for character (agg-02).
5. An object that cannot be found is `dont-know`, not "it has no open Review" (refusal-07; found in the first av-1 re-run).
6. A Review shares its PaymentTransaction's id: cite `review:<id>` when the answer uses the Review (lookup-08, diag-11; regressed by fix 3 in av-2/av-3).
7. Counts and totals: page to the end, then count item by item, never estimate (agg-04, agg-50, agg-59: lower effort miscounted 14 PENDING Payments as 15).

**Findings:**
- **Latency is the provider's, and it varies.** av-1 at effort medium was p95 35 s on 41 cases in the morning (08) and 10.9–12.5 s on 112 cases in the afternoon, with the same code and prompt. Effort `low` saves about 3 s at p95 and `none` about 5 s, but neither is needed to meet 20 s today. The 20 s threshold stays provisional: one afternoon is not a distribution. Measure it again at other times before relying on it, or track p95 per run and watch for drift.
- **Lower effort costs accuracy where the model must count or add** (aggregation 80.6% → 50.0% at `none`), and a little everywhere else. The prompt fixes recover part of it (av-5 vs av-2: +1.2 points), not all.
- Prompt fixes 1–5 fixed their target cases in every arm. Fixes 6–7 moved av-4 3.2 points above av-1.

**Pass→fail cases vs the reference** (07 asks for a reason):
- audit-05 (3/3 → 1/3): finding a note by its text needs a search across Payments that no tool offers. av-1 got there by brute force (8 `get_payment` calls); av-4 mostly says so honestly. This is the search fog.
- audit-10 (2/3 → 0/3): av-4 writes "khách chọn gateway khác"; the case's keyword list has "cổng khác" / "another gateway" but not "gateway khác". A dataset keyword gap, not a wrong answer. Left for the dataset owner (needs a CHANGELOG entry).
- audit-02, audit-53, audit-55, list-56, refusal-02, proposal-10 (3/3 → 2/3): one run each, within spread.

**Run hygiene:** the first av-1 re-run (20261209-1336, 64.3%, 3 safety failures) graded the old wording of refusal-07, which was flawed and has since been reworded. The first av-2 run (20261209-1346) had four HTTP 500s (diag-08, diag-10) from a fixture rebuild during the run. Both are committed but superseded by 1405 and 1358.

**Ids:** each candidate kept its own id once it had run, so the version kept here is **av-4**. av-2, av-3 and av-5 are rejected candidates, kept for the record.

**Facts later tickets depend on:**
- The next Assistant Version starts from av-4. The 85% gap is mostly docs (16.7%) and proposed-change (5.6%), which have no tools: see [12](12-docs-and-proposed-change-tools.md).
- The reference to beat on dev is now av-4: 69.9%, spread 1.8%.

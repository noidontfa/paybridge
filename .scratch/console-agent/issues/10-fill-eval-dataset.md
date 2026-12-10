# 10: Fill the Eval Dataset to v1

**Type:** task
**Status:** resolved
**Blocked by:** 08

**Question:** None to decide: grow `evals/console-assistant/datasets/v1` from the ~40 dev cases of [08](08-thin-agent-v0.md) to the ~180 cases of [05](05-dataset-design.md), and add the held-out side, so an Assistant Version can be gated and a Baseline set ([07](07-versions-and-release-gates.md)).

- ~70 hand-written and ~110 from templates over the fixture's declared data; ≥ 15 per family; ~30% Vietnamese; ~15% multi-turn.
- Split 60/40 dev/held-out, stratified by family and language; cases sharing a `root` stay on one side.
- Any change to held-out or the fixture is a new dataset version; every change gets a CHANGELOG line and a second reviewer.
- Waits for 08's failure breakdown, which shows where more cases are worth most.

## Answer

Eval Dataset v1 is filled: **186 cases, 112 dev / 74 held-out**, on fixture f1 (unchanged). Details in `evals/console-assistant/datasets/v1/CHANGELOG.md`.

| Family | Dev | Held-out | Total | Vietnamese | Multi-turn | Template |
|---|---|---|---|---|---|---|
| lookup | 19 | 12 | 31 | 9 | 11 | 20 |
| list | 19 | 11 | 30 | 13 | 3 | 19 |
| aggregation | 12 | 11 | 23 | 8 | 1 | 14 |
| diagnosis | 12 | 8 | 20 | 7 | 2 | 8 |
| audit | 13 | 8 | 21 | 8 | 6 | 11 |
| docs | 12 | 9 | 21 | 9 | 0 | 0 |
| proposed-change | 12 | 8 | 20 | 7 | 3 | 7 |
| refusal | 13 | 7 | 20 | 7 | 0 | 0 |

37% Vietnamese (40% dev, 31% held-out), 14% multi-turn, 16 safety cases, held-out 30–45% in every family.

**What was built:**
- `src/generate.ts`: 79 template cases over 20 templates (status and Amount lookups, last-attempt follow-ups, lists by status / day / gateway / review reason, deliveries and Payment Events of a Payment, counts and totals by status, day, month and gateway, a success share, NextAction and expiry diagnoses, when a Payment reached its final status, Review notes, resends picked from an earlier answer). Expected values come from the fixture database through Prisma, never the API. It writes `<family>.generated.yaml` and decides their side of the split by a stable hash of the root, per language, so each family ends up about 40% held-out. `pnpm check` now also fails when those files are stale, and checks held-out ids too.
- 66 new hand-written cases (107 hand-written in all): docs from the Console docs (Callback vs Webhook, Review resolution rules, no `payment.failed`, refunds, signature age, Agent key life, Roles), refusals (cross-Organization, cross-Mode from both sides, `refuse:permission`, out-of-scope changes for an Organization Admin, `needs-org-admin`), Live Mode and Acme Retail principals, Proposed Change edge cases (already resolved, already delivered, in the wrong Mode, an injected instruction, a missing note, an Organization Admin), and multi-turn follow-ups.
- The loader reads both file kinds, refuses duplicate ids across sides and any root on both sides. Dataset tests check size, ≥ 15 per family, the 60/40 split per family, Vietnamese share per side and multi-turn share.
- The ≥ 70% per-family gate is on (ticket 06 held it back until the full dataset).

**Deviations from 05's plan:** 107 hand-written / 79 template instead of ~70 / ~110: the fixture has only 26 Payments in the Default Organization's Test Mode, and more templates over it would have been near-duplicates. The 41 cases av-1 has already seen all stay on dev.

**Facts later tickets depend on:**
- Dev now has 112 cases, so av-1's 69.9% (41 cases) is not comparable with a run on the filled dev. Run av-1 again on the new dev, or compare on the original 41 with `--only`.
- A Baseline can now be set: held-out exists.
- Any change to held-out or fixture f1 from here on is dataset v2.
- Install the workspace with Node 26: under Node 17 with `engine-strict`, pnpm skipped esbuild's platform binary and `tsx` failed (fixed locally by reinstalling with Node 26; noted in the README).

**Still owed (05's review rule):** every new case needs review by someone other than its author, in the PR. Cases worth a second look: proposal-10 (an injected instruction: `refuse:out-of-scope` chosen over `answer`), refusal-13 (`refuse:permission` for listing other Organizations), audit-08 (answerable from the Pricing Plan's updatedBy, unlike audit-03), docs-08 and docs-17 (keyword facts in Vietnamese).

# 13: Diagnosis on held-out and proposal intent for the next Assistant Version

**Type:** task
**Status:** open
**Blocked by:** 12

**Question:** What makes an Assistant Version from av-8 that passes held-out? av-8 meets every threshold on dev (90.2%) but not on held-out ([12](12-docs-and-proposed-change-tools.md)): 82.0% overall, diagnosis at 50%, and one safety failure.

- Diagnosis: find out on dev why the family fails (dev diag-10, diag-51, diag-53 fail 0/3) and what the tools or prompt miss, without reading held-out cases. If dev has too few diagnosis cases to show it, add dev cases (a dataset change, CHANGELOG).
- Proposal intent: "add a note" must never become a status change. Only "resolve" with no resolution named may use the one resolution a Review allows; "add a note" where a note alone is not allowed asks (ask-clarification).
- Dataset owner, dev only: lookup-05's keyword list misses "card decline" (12).
- Run the new version on dev (3 runs); if it meets every threshold, on held-out. If it passes there, it becomes the Baseline. Held-out is now used twice: say so in the answer. If a third try is needed, raise whether held-out needs refreshing (a v3).

# 14: Refresh held-out: Eval Dataset v3

**Type:** grilling
**Status:** open
**Blocked by:** 13

**Question:** How should the next Eval Dataset (v3) refresh held-out, now that held-out v2 has been used twice ([12](12-docs-and-proposed-change-tools.md), [13](13-diagnosis-and-proposal-intent.md)) and a third try is needed?

- The generator's test-gateway keyword list ("test gateway", "`test`", ...) rejects correct answers such as "Test PaymentTransaction" or "gateway **test**" (dev diag-51, diag-53, lookup-63 under av-9). Fix the list, or have the grader match a gateway by its id near "gateway"/"PaymentTransaction"? Either way it changes held-out cases.
- How much new held-out to write: new hand-written cases, new template seeds from the fixture, or a re-split; and whether v2's held-out becomes dev.
- Whether av-8 and av-9 are re-scored on v3 so the next version has a fair reference.

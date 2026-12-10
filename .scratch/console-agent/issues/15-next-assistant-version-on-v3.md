# 15: Next Assistant Version on Eval Dataset v3

**Type:** task
**Status:** open
**Blocked by:** 14

**Question:** Does an Assistant Version from av-9 pass held-out on Eval Dataset v3 and become the Baseline?

- Fix av-9's dev regressions: list-03 (names the retrying delivery but not its Payment, once in the wrong language) and proposal-03 (cites the Payment, not the Review). Look at docs-09 and av-9's wider spread (5.4% against av-8's 1.8%).
- Run on dev v3 (3 runs); if it meets every threshold, on held-out v3. If it passes, move `baseline.yaml`.

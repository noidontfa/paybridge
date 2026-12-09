# 10: Fill the Eval Dataset to v1

**Type:** task
**Status:** open
**Blocked by:** 08

**Question:** None to decide: grow `evals/console-assistant/datasets/v1` from the ~40 dev cases of [08](08-thin-agent-v0.md) to the ~180 cases of [05](05-dataset-design.md), and add the held-out side, so an Assistant Version can be gated and a Baseline set ([07](07-versions-and-release-gates.md)).

- ~70 hand-written and ~110 from templates over the fixture's declared data; ≥ 15 per family; ~30% Vietnamese; ~15% multi-turn.
- Split 60/40 dev/held-out, stratified by family and language; cases sharing a `root` stay on one side.
- Any change to held-out or the fixture is a new dataset version; every change gets a CHANGELOG line and a second reviewer.
- Waits for 08's failure breakdown, which shows where more cases are worth most.

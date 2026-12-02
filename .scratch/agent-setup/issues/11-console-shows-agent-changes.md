# 11: Console shows agent changes

**What to build:** Every place in the Console that shows who made a change shows an agent's changes as "Agent *label* (created by *name*)". See the [spec](../spec.md) (Audit, Console) and [ADR 0014](../../../docs/adr/0014-agent-changes-are-recorded-under-the-agent-key-and-its-creator.md).

**Blocked by:** 01 (Widen the audit Actor), 04 (Agent creates and updates a Test Pricing Plan)

**Status:** ready-for-agent

- [ ] Each place that shows who made a change displays an agent's change in the "Agent *label* (created by *name*)" form.
- [ ] A Super Admin's change still shows as made by the platform.
- [ ] Existing changes display as they did before.
- [ ] Console end-to-end test: a Pricing Plan created by an agent shows the agent's label.

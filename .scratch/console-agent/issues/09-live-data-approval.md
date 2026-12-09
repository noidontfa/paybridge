# 09: Approval to send Live data to the model provider

**Type:** task
**Status:** open
**Blocked by:** None

**Question:** Before the Console Assistant reads Live Mode data, is PayBridge's Anthropic organization covered by zero data retention (or does it need an arrangement), and who in the business approves sending payment data and Customer References to the model provider?

HITL checklist: check the Anthropic organization's data-retention terms and ZDR status; get a named approver's decision on which fields may leave PayBridge in Live Mode; record the outcome and any conditions (e.g. Test-only until approved). Facts from the runtime research in [04](04-runtime-and-provider.md): only ZDR-eligible API features are used. Does not block v0 against the seeded fixture; it gates any Live release.

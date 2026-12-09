# 12: Docs and Proposed Change tools for the next Assistant Version

**Type:** task
**Status:** open
**Blocked by:** 11

**Question:** Which tools close the gap from av-4 (69.9% on dev) to the 85% and per-family thresholds? Two families have no tools: docs (16.7%: 12 dev cases answer from the Console docs) and proposed-change (5.6%: resolve a Review, resend a Webhook delivery, behaviour fixed in [03](03-identity-and-authority.md)). Every other family is at or near 70% already ([11](11-av2-latency-and-prompt.md)).

- Docs: how the Console Assistant reads the docs. The options are the whole docs in the cached prompt prefix, a keyword lookup tool, or semantic search (fog: "Search"). Pick the cheapest one that passes the docs family.
- Proposed Changes: the `propose_resolve_review` / `propose_resend_webhook_delivery` tools that return a Proposed Change for the browser to confirm, per ADR 0019, with no write from the agent.
- Make the next Assistant Version from av-4 with both, run it on dev (3 runs) and, if it meets every threshold, on held-out. If it passes there, it becomes the Baseline.

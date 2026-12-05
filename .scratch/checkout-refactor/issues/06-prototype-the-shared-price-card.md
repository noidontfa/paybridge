# 06: Prototype the shared price card

**What to build:** a throwaway prototype answering one question: can one price card, written once with plain CSS, be drawn by Preact (through its React compatibility layer, as in the SDK) and by React (as in the Console), each inside a Shadow DOM, and look and behave the same? Spec: [../spec.md](../spec.md), ADR 0016.

**Blocked by:** 01: Extract the shared UI package.

**Status:** ready-for-agent

- [ ] The card is drawn both ways from the same source, with the shared design tokens and a main colour override.
- [ ] Sizes are in `px` and unaffected by the host page's base font size or styles.
- [ ] The size of the Preact bundle is measured.
- [ ] The answer and anything learned about package layout and build setup are recorded under `## Comments` in this ticket.
- [ ] Prototype code is not merged into the product.
- [ ] If the card cannot be shared cleanly, stop and bring it back as a decision.

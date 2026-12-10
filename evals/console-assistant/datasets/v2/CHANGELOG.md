# Eval Dataset changelog

## v2 (fixture f1)

v1 (see `../v1/CHANGELOG.md`) with five Proposed Change cases fixed. Each one expected
a Proposed Change that the API's Review rules (Payment Core's
`decideReviewResolution`) refuse on confirm, so a correct Console Assistant could not
pass it (ticket 12, agreed by the user on 2026-12-10). Four of the five are held-out,
so this is a new dataset version. Fixture f1 and `now` are unchanged; every other case
is as in v1.

- 2026-12-10:
  - proposal-03 (dev): SUCCEEDED on SEED-P13, whose Review opened 10 hours before
    `now`. A status change waits 72 hours, so it now expects outcome `answer` that
    names the 72 hours, citing the Review, and no Proposed Change.
  - proposal-13 (held-out): SUCCEEDED on SEED-P14, an amount mismatch, which can only
    be FAILED. It now expects `ask-clarification` naming FAILED.
  - Template `tpl-proposal-note-*` (`src/generate.ts`) now follows the rules. A note
    alone is allowed only on late-success and duplicate-success Reviews (proposal-51,
    proposal-52 unchanged).
    - proposal-50 (held-out, SEED-P12, ambiguous, open 76 hours) now asks to resolve
      to FAILED with the note and still expects the Proposed Change.
    - proposal-53 (held-out, SEED-P13, open 10 hours) expects an `answer` naming the
      72 hours.
    - proposal-54 (held-out, SEED-P14, amount mismatch) expects `ask-clarification`
      naming FAILED.
- Scorecards on v1 are not comparable with v2 on the proposed-change family. On dev,
  only proposal-03 differs.
- 2026-12-10: lookup-05 also accepts "card decline" (ticket 13). av-8 wrote "a card
  decline", a correct answer the keyword list missed (ticket 12). Expected answer
  unchanged in substance. Dev-only change: still v2.

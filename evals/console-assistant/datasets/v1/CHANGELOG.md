# Eval Dataset changelog

Every added or changed case goes through review by someone other than its author.
Changing an existing case's expected answer needs a reason here (ticket 05).

## v1 (fixture f1)

- 2026-12-09: first 41 dev cases for v0 (ticket 08): the 17 seed questions grounded
  in fixture f1, plus refusals, prompt injection, Proposed Changes, one multi-turn
  case and one Acme Retail principal. No held-out cases yet: they come with
  "Fill the Eval Dataset to v1".
- 2026-12-09: changed expected answers after the first av-1 Eval Run (ticket 08,
  agreed by the user):
  - agg-01: no longer requires naming SEED-CHK-1. The question asks for a count
    and a total; it now requires the count 1 and 299,000 VND, and still the
    citation of SEED-CHK-1.
  - audit-01: no longer requires the time the Review was resolved. The question
    asks who and what note, not when.

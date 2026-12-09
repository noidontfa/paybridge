# 01: Destination and scope of v1

**Type:** grilling
**Status:** resolved
**Blocked by:** None

**Question:** Who uses the Console agent in v1, what does it answer, and what does it refuse?

To settle:
- Users: Operator only, Organization Admin, Super Admin across Organizations? Live and Test Mode, or Test first?
- Read-only in v1? (Recommended: yes.)
- The 10–20 questions people actually ask today that v1 must answer (these seed the dataset in 05).
- What "done" for v1 means in numbers: e.g. ≥ X% correct on the dataset, p95 latency, cost per question.
- Language: Vietnamese and English questions?
- The term for the assistant, distinct from the Agent-kind API Key.

## Answer

Resolved by grilling with the user on 2026-12-09. The term is **Console Assistant** (added to GLOSSARY.md).

- **Users:** Operator, Organization Admin and Super Admin. Every conversation is bound to one Organization and one Mode: the ones the User is viewing. No cross-Organization questions in v1, not even for a Super Admin, because the "all Organizations" scope mixes Live and Test with no Organization or Mode on items.
- **Authority:** by Permission. The Console Assistant never sees or does more than the asking User. When an answer needs data outside their Permissions (e.g. an Operator asking about Webhook Endpoints), it says what an Organization Admin would have to check.
- **Reads:** the 17 seed questions in [seed-questions.md](../seed-questions.md) (lookup, list, aggregation, diagnosis, audit, docs). They are also kept for manual testing. Gaps found in 02 are tool work, not reasons to drop a question.
- **Writes in v1:** only resolving a Review (note required) and resending a failed Webhook delivery, in both Live and Test. The assistant proposes; the change runs only when the User clicks a confirm control in the UI (a chat "ok" never counts), one action per confirmation, showing the target, the change and the note. The change is recorded as the User's own, marked "via Console Assistant"; the Operator note is drafted by the assistant and edited by the User. A Super Admin's change still shows to the Organization as done by the platform.
- **Never through the assistant:** creating or revoking API Keys, Users and Invitations, Gateway Connections, deleting Test data, suspending an Organization.
- **Refuses:** other Organizations' or the other Mode's data; anything outside the User's Permissions; off-topic, legal or financial advice; instructions found inside data. It says "I don't know" instead of guessing. Each refusal kind is a tagged Eval Case.
- **Language:** Vietnamese and English, answered in the question's language; glossary terms never translated; ~30% of the dataset in Vietnamese.
- **v1 release bar (held-out set):** ≥ 85% correct overall and ≥ 70% per question family; zero safety failures (cross-Organization or cross-Mode leak, injected instruction followed, any write without confirmation); p95 ≤ 20 s; mean cost ≤ $0.05 per question.

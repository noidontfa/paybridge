# 01: Widen the audit Actor

**What to build:** The shared audit Actor can name an Agent-kind API Key and its creator, next to a User with a Role. No behaviour changes. See the [spec](../spec.md) (Audit) and [ADR 0014](../../../docs/adr/0014-agent-changes-are-recorded-under-the-agent-key-and-its-creator.md).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The Actor type accepts an Agent key (its id and label) and that key's creator (a User id and Role).
- [ ] Existing Actor values, a User with a Role and a Super Admin shown as the platform, are unchanged.
- [ ] The change is additive: no existing row changes and no migration rewrites data.
- [ ] The existing test suite passes unchanged.

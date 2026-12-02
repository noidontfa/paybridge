# 02: Create, list and revoke Agent-kind API Keys in Test Mode

**What to build:** An Organization Admin creates an Agent-kind API Key in Test Mode from the Console. The full key appears once. The key list shows its kind, creator, last-used time and expiry date. See the [spec](../spec.md) (API Key kind, Console) and [ADR 0013](../../../docs/adr/0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md).

**Blocked by:** None (Test Mode tickets 01 to 09 are done)

**Status:** ready-for-agent

- [ ] The creation screen offers Test Mode only, asks for a label, and shows the fixed Permission list read-only.
- [ ] The full key is shown once with a copy button. Later views show only the label, kind, creator, last-used time and expiry date.
- [ ] Each Agent key expires 90 days after creation, unless it is revoked first.
- [ ] An Organization Admin can revoke an Agent key. An Operator cannot create or revoke one.
- [ ] Integration tests: the kind is stored; creating a Live Agent key is refused; a Payments key still works as before.

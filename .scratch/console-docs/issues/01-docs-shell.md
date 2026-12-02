# 01: Docs shell with a real overview page

**What to build:** An Organization Admin or Super Admin opens Docs in the sidebar and lands on a real overview page with the payment-flow diagram (theme-aware), a left-hand table of contents and previous/next links. Docs pages are written in MDX with a small component set (Step, Screenshot, Callout, Snippet), and a single typed page list drives the table of contents, so adding a page means one MDX file and one list entry. The sidebar item and the docs routes are gated on an existing Permission that only Organization Admins and Super Admins hold; an Operator sees no item and gets nothing at the URLs. Read the MDX guide shipped with the installed Next first.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

See [spec](../spec.md).

- [ ] An Admin sees Docs in the sidebar and the overview with the flow diagram
- [ ] An Operator sees no Docs item and gets nothing at any docs route
- [ ] Adding a page needs only one MDX file and one list entry
- [ ] Unit test: every page-list entry has a content file
- [ ] Playwright (mock mode): Admin and Operator cases pass
- [ ] Lint, typecheck and build pass

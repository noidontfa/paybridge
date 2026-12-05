# 02: Run the checkout app on Next.js

**What to build:** Next.js replaces the hand-written Node server of the checkout app. Every public address behaves as before and the pages still look and work as before; later tickets rebuild them one by one. Spec: [../spec.md](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The versioned SDK addresses (with their caching and deployment configuration), checkout page, return page, Test Gateway page and health check are served by the Next.js app with today's status codes and security headers.
- [ ] The checkout page's `frame-ancestors` is still decided per request by asking the API, and is `'none'` when the key or host page is refused.
- [ ] Start command, port and environment variables are unchanged, and deployment settings are read when the server starts, so one build runs in any environment.
- [ ] The app holds no state and stays separate from the Console (ADR 0004).
- [ ] The HTTP tests start the built app against the stand-in API and keep the same checks.
- [ ] The old Node server is removed once nothing uses it.
- [ ] The end-to-end tests (including the agent setup scenario), the sample shop's tests and CI pass.
- [ ] The checkout app's README and the local testing guide describe the new build.

# 02: Run the checkout app on Next.js

**What to build:** Next.js replaces the hand-written Node server of the checkout app. Every public address behaves as before and the pages still look and work as before; later tickets rebuild them one by one. Spec: [../spec.md](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The versioned SDK addresses (with their caching and deployment configuration), checkout page, return page, Test Gateway page and health check are served by the Next.js app with today's status codes and security headers.
- [x] The checkout page's `frame-ancestors` is still decided per request by asking the API, and is `'none'` when the key or host page is refused.
- [x] Start command, port and environment variables are unchanged, and deployment settings are read when the server starts, so one build runs in any environment.
- [x] The app holds no state and stays separate from the Console (ADR 0004).
- [x] The HTTP tests start the built app against the stand-in API and keep the same checks.
- [x] The old Node server is removed once nothing uses it.
- [ ] The end-to-end tests (including the agent setup scenario), the sample shop's tests and CI pass.
- [x] The checkout app's README and the local testing guide describe the new build.

## Answer

Done in `4eb6f38` (`refactor(checkout): run the checkout app on Next.js`), `dbe189e` (`feat/checkout-refactor` merged into the ticket branch) and `c1c180e` (HTTP test run leaves no app running when killed), merged into `feat/checkout-refactor` by `69ac678` without conflicts. At the merge, install, lint, type check, unit tests and build passed for the whole repo. End-to-end tests were not rerun there (the merged tree is identical to `c1c180e`); the ticket branch's run logs show checkout 24/24, including the agent setup scenario, and sample shop 4/4, from a run just before `c1c180e`, which changes only `src/server/server.test.ts`.

The last-but-one checkbox stays open only because GitHub CI has not run: nothing is pushed.

For later tickets:

- **Imports:** files that Next.js compiles (`src/app/`, `src/server/`, `src/proxy.ts`, `src/instrumentation.ts`) import each other without `.js`.
- **Checkout and return pages (03, 04):** replace `src/app/{return,checkout}/route.ts` with `page.tsx`, and add the nonce policy in `src/proxy.ts`.
- **Policies and settings:** the checkout and return policies are in `src/server/policies.ts`. Anything that uses settings from `deployment()` needs dynamic rendering.
- **SDK:** serving is in `src/server/sdk.ts`.
- **Test Gateway (05):** a route handler is a poor host for `'use client'` shared components. A Pages Router page with `unstable_runtimeJS: false` worked in a throwaway production build with `GET`/`POST`, `Origin: null`, 409 and 303, and custom headers; such a page must itself keep the 405 answer and the 1024-byte form limit.

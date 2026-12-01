# 01: The return page adds `paymentId` to the URLs it forwards to

**What to build:** When PayBridge's `/return` page forwards the Customer to a success URL, cancel URL or the host page, the URL carries `?paymentId=<id>`, so the Organization's own page knows which Payment to look up. See the [spec](../spec.md) (PayBridge: `paymentId` on forwarded URLs).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The forward target built in `apps/checkout/src/return/` (`forwardTarget` in `return-context.ts`, or where its result is used in `return/main.ts`) gets a `paymentId` query parameter; existing query parameters and the fragment are kept.
- [ ] Applies to every target: the snippet's success and cancel URLs, the Pricing Plan's, and the host page fallback.
- [ ] Unit tests in `return-context.test.ts` cover each target kind and a target that already has query parameters.
- [ ] Existing e2e tests (`apps/checkout/e2e/redirect.spec.ts`, `test-gateway.spec.ts`) still pass; adjust any URL assertions that now see `paymentId`.
- [ ] `apps/checkout/README.md` (Return page section) documents `paymentId` and says it is not proof: the server must read the Payment with its API Key.

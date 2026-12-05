# 03: Rebuild the return page

**What to build:** a Customer coming back from a redirect PaymentGateway sees the result on a Next.js page with the Console's design, in the Pricing Table's language, colour and theme, and is forwarded as before. This is the first rebuilt page, so it sets up what the checkout page will reuse. Spec: [../spec.md](../spec.md).

**Blocked by:** 01: Extract the shared UI package; 02: Run the checkout app on Next.js.

**Status:** ready-for-agent

- [ ] The page uses the shared components and theme and the self-hosted Lexend font.
- [ ] The Organization's main colour takes the place of the primary colour, and its light or dark theme and language apply.
- [ ] Same steps, content and wording as before; a restyle only.
- [ ] `script-src` allows Next.js inline scripts only by a per-request nonce and never gets `'unsafe-inline'`; all other directives are unchanged.
- [ ] HTTP tests check that the nonce differs between requests; an end-to-end test checks that no script is blocked.
- [ ] The existing redirect end-to-end cases and return-context unit tests pass without weaker assertions.
- [ ] Documentation and screenshots showing this page are updated.

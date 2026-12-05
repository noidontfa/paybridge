# 04: Rebuild the checkout page

**What to build:** a Customer pays in the checkout window on a Next.js page with the Console's design: choosing a PaymentGateway, the email step, QR, redirect, Stripe, switching gateway, resuming an open Payment and the final result. Spec: [../spec.md](../spec.md).

**Blocked by:** 03: Rebuild the return page.

**Status:** ready-for-agent

- [ ] The page uses the shared components, theme and Lexend; the Organization's main colour, theme and language apply.
- [ ] Same steps, content and wording as before; a restyle only.
- [ ] Stripe's card form is given the Pricing Table's theme and main colour.
- [ ] The message protocol with the SDK is unchanged and stays compatible with the 1.0.0 script.
- [ ] The checkout session token and where it is stored are unchanged, so a Payment opened before the release is resumed after it.
- [ ] The nonce policy applies, Stripe.js still loads, and no script is blocked.
- [ ] Focus is visible, controls are large enough on touch screens, status changes and errors are announced, and the page fits a narrow screen.
- [ ] Existing end-to-end cases and unit tests (message protocol, session token, email rule, Stripe) pass; Stripe appearance is covered.
- [ ] Documentation and screenshots showing this page are updated.

# 05: Rebuild the Test Gateway page

**What to build:** someone testing in Test Mode chooses how a PaymentTransaction ends on a Next.js page with the Console's design that follows the device's light or dark setting and works without running any script. This is the part that fits Next.js least, so take it early. Spec: [../spec.md](../spec.md).

**Blocked by:** 01: Extract the shared UI package; 02: Run the checkout app on Next.js.

**Status:** ready-for-agent

- [ ] The page is server-rendered with plain HTML forms and offers the same outcomes, content and wording.
- [ ] `GET` and `POST` stay on the same address, with the same URL-encoded fields, size limit, status codes and redirect.
- [ ] The policy keeps `script-src 'none'`; the only addition is styles and fonts from the app's own origin.
- [ ] `Referrer-Policy: no-referrer` is kept; check that it does not break form submission (a risk with Next.js server actions).
- [ ] An end-to-end test completes a payment through this page with scripting turned off.
- [ ] Existing HTTP and end-to-end Test Gateway cases pass.
- [ ] If these requirements cannot be met in Next.js, stop and bring it back as a decision.

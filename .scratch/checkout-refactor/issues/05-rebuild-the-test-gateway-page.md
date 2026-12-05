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

## Comments

### 2026-12-05: decision by the user: App Router only

The app stays App Router only; no Pages Router page is added (ticket 02's answer had found that one would work). The Test Gateway page remains a route handler that writes the HTML itself, styled with the shared design tokens and theme and look-alike markup, so it does not use the shared React components. This overrides the spec and this ticket where they differ. All other requirements stand.

How it is built:

- The markup reuses the class functions of the shared Button and Badge (`buttonVariants`, `badgeVariants`) without rendering any component. Card and Input offer none, so their classes are copied in `apps/checkout/src/server/test-gateway.ts` and must be kept alike by hand.
- `apps/checkout/build.ts` compiles `@paybridge/ui/theme.css` with Tailwind into a stylesheet served at `/assets/test-gateway/page.css`. A build step rewrites the theme's `.dark` rule into `@media (prefers-color-scheme: dark)`, so the values are written only in `packages/ui`; the build fails if that rule disappears.
- Lexend comes from the `@fontsource-variable/lexend` package (OFL-1.1), as `next/font` gives a route handler no stylesheet. The pages Next.js renders (ticket 03) keep taking it from `next/font`.
- The policy gained `style-src 'self'` and `font-src 'self'`. Its earlier `'unsafe-inline'` for styles is kept as the ticket words it, although the page no longer has inline styles.

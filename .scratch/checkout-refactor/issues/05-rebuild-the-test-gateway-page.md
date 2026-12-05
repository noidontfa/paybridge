# 05: Rebuild the Test Gateway page

**What to build:** someone testing in Test Mode chooses how a PaymentTransaction ends on a Next.js page with the Console's design that follows the device's light or dark setting and works without running any script. This is the part that fits Next.js least, so take it early. Spec: [../spec.md](../spec.md).

**Blocked by:** 01: Extract the shared UI package; 02: Run the checkout app on Next.js.

**Status:** resolved

- [x] The page is server-rendered with plain HTML forms and offers the same outcomes, content and wording.
- [x] `GET` and `POST` stay on the same address, with the same URL-encoded fields, size limit, status codes and redirect.
- [x] The policy keeps `script-src 'none'`; the only addition is styles and fonts from the app's own origin.
- [x] `Referrer-Policy: no-referrer` is kept; check that it does not break form submission (a risk with Next.js server actions).
- [x] An end-to-end test completes a payment through this page with scripting turned off.
- [x] Existing HTTP and end-to-end Test Gateway cases pass.
- [x] If these requirements cannot be met in Next.js, stop and bring it back as a decision.

## Comments

### 2026-12-05: decision by the user: App Router only

The app stays App Router only; no Pages Router page is added (ticket 02's answer had found that one would work). The Test Gateway page remains a route handler that writes the HTML itself, styled with the shared design tokens and theme and look-alike markup, so it does not use the shared React components. This overrides the spec and this ticket where they differ. All other requirements stand.

How it is built:

- The markup reuses the class functions of the shared Button and Badge (`buttonVariants`, `badgeVariants`) without rendering any component. Card and Input offer none, so their classes are copied in `apps/checkout/src/server/test-gateway.ts` and must be kept alike by hand.
- `apps/checkout/build.ts` compiles `@paybridge/ui/theme.css` with Tailwind into a stylesheet served at `/assets/test-gateway/page.css`. A build step rewrites the theme's `.dark` rule into `@media (prefers-color-scheme: dark)`, so the values are written only in `packages/ui`; the build fails if that rule disappears.
- Lexend comes from the `@fontsource-variable/lexend` package (OFL-1.1), as `next/font` gives a route handler no stylesheet. The pages Next.js renders (ticket 03) keep taking it from `next/font`.
- The policy gained `style-src 'self'` and `font-src 'self'`. Its earlier `'unsafe-inline'` for styles is kept as the ticket words it, although the page no longer has inline styles.

## Answer

Done in `f032d35` (`feat(checkout): rebuild the Test Gateway page with the design system`), with `feat/checkout-refactor` merged into the ticket branch by `2b2f284` and `302f945` (the latter had conflicts), and merged into `feat/checkout-refactor` by `776bca0` without conflicts; the merged tree is identical to `302f945`. At the merge, install (frozen lockfile), lint, type check, unit tests (HTTP tests included) and build passed for the whole repo, without cache. End-to-end tests were not rerun there; the end-to-end checkboxes rest on the ticket branch's last run just before `302f945` was committed (checkout 31/31, sample shop 4/4, system Chrome). GitHub CI has not run: nothing is pushed.

The last checkbox did not call for a new stop: the requirements are met in Next.js, under the App Router decision above.

Notes:

- By the user's decision, the page stays an App Router route handler that writes its own HTML.
- The Card and Input classes are copied by hand from `packages/ui`.
- `apps/checkout/build.ts` compiles the page's stylesheet (`src/test-gateway/`), turning the theme's `.dark` rule into `prefers-color-scheme: dark`.
- Lexend comes from `@fontsource-variable/lexend` here and from `next/font` on the pages Next.js renders.
- `style-src` keeps the old `'unsafe-inline'`.

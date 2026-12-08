# 06: Prototype the shared price card

**What to build:** a throwaway prototype answering one question: can one price card, written once with plain CSS, be drawn by Preact (through its React compatibility layer, as in the SDK) and by React (as in the Console), each inside a Shadow DOM, and look and behave the same? Spec: [../spec.md](../spec.md), ADR 0016.

**Blocked by:** 01: Extract the shared UI package.

**Status:** resolved

- [x] The card is drawn both ways from the same source, with the shared design tokens and a main colour override.
- [x] Sizes are in `px` and unaffected by the host page's base font size or styles.
- [x] The size of the Preact bundle is measured.
- [x] The answer and anything learned about package layout and build setup are recorded under `## Comments` in this ticket.
- [x] Prototype code is not merged into the product.
- [x] If the card cannot be shared cleanly, stop and bring it back as a decision.

## Answer

Yes, the card can be shared cleanly: one `.tsx` source and one plain stylesheet looked and behaved the same under Preact and React, each in a Shadow DOM, so no decision is needed (the last checkbox's condition did not arise). Package layout, build setup, bundle sizes, what was not tried and an optional, non-blocking choice of a smaller Preact build are under `## Comments` below, for ticket 07.

The prototype stays outside the product, in `/private/tmp/claude-501/s/946874138323/scratchpad/proto-card/` (scratch space that a reboot or cleanup can remove). The ticket branch, with only the ticket comments, is merged into `feat/checkout-refactor`.

## Comments

### Prototype result (2026-12-05)

**Answer: yes, the card can be shared cleanly.** One `.tsx` source and one plain stylesheet, drawn by Preact 11.2.0 and by React 19.3.1, each in a Shadow DOM, gave the same DOM, accessibility tree, screenshot bytes and behaviour in system Chrome. No decision is needed to go on.

The prototype is in `/private/tmp/claude-501/s/946874138323/scratchpad/proto-card/` (scratch space: a reboot or cleanup can remove it). `pnpm test` there rebuilds and runs everything: 44 Playwright tests, 2 jsdom tests and a type check for each framework.

What was checked, with the same input to both renderers:

- Same DOM, accessibility tree and pixels: light/`vi` and dark/`en` with another main colour, on a plain and on a hostile host page. A control test shows the pixel comparison catches a one-step colour change.
- Same behaviour: choosing by click, Enter and Space; nothing for a Pricing Plan that cannot be bought; preview mode; live updates (reorder, theme, language, main colour added and removed, card nodes kept by key); markup in a name stays text.
- Content and order of today's SDK, description above price.
- Shared tokens, main colour in place of `--primary` with white text, dark tokens, 44px controls, focus indicator, no sideways overflow at 360px.
- Host `html { font-size: 40px }`, the end-to-end host page's hostile CSS, inherited letter spacing and transforms, and `* { --primary: hotpink }` change no box or text metric.
- A Next.js 16.4.6 (Turbopack) production build consuming the package as source, under hostile global styles with `html.dark`, drew the same pixels as the Preact page, and its button reported the choice.

### Package layout and build setup for ticket 07

Layout tried (`price-card/` in the prototype), e.g. `packages/price-card`:

- `src/price-table.tsx`: `PriceTable({ look, plans, onChoose? })`. It imports nothing from React but the automatic JSX runtime (no hooks, context, refs or portals). Keep it so. `look` and `plans` are structural subsets of the SDK's `PricingTable`, so the SDK passes the API answer as is. The Console maps `recommended = plan.id === recommendedPlanId` and `buyable = status === 'ACTIVE'`.
- Without `onChoose` (the preview) buttons stay enabled, get `tabindex="-1"` and do nothing.
- The component renders its own `<style>`, so neither host can style it differently. The host only attaches the shadow root.
- `src/words.ts`: the four card words and `formatAmount`. Checkout's `shared/i18n.ts` should take both from here, not keep a copy. Give it its own export so pages and server code do not pull in the component.
- `src/price-card.css` plus `scripts/build-styles.mjs`, which writes `src/styles.generated.ts` (one string). A generated TS module needs no loader in esbuild, Turbopack, Vite or tsc; a raw CSS import would need a different mechanism in each. Suggested: commit the generated file and add a test that fails when it is stale (the prototype generates it before each build and has no such test).
- The generator turns `:root` into `.pb-root` and `rem` into `px` (x16) in `@paybridge/ui/tokens.css`, and fails if either remains. Declaring the tokens on the card's own root rather than on `:host` keeps host rules such as `* { --primary: ... }` out. `.dark` needs no rewrite: put the class on `.pb-root`.

Things the stylesheet has to supply itself:

- The type scale and the `xl` radius live in `theme.css` (Tailwind), not `tokens.css`. The prototype writes font sizes in `px` and `calc(var(--radius) * 1.4)`.
- The focus indicator and `box-sizing` are repeated from the theme.
- Hover with a main colour: `filter: brightness(0.88)`. A `color-mix()` value for `--primary-hover` would leave older browsers with no background.
- An unusable main colour now falls back to the theme's primary, not `#4f46e5`. The API only accepts `#rrggbb`, and the seeded colour is `#4f46e5`, so existing assertions are unaffected.
- `--ring` is left as the theme's.

Build setup:

- **SDK (esbuild):** `jsx: 'automatic'`, `alias: { react: 'preact/compat', 'react-dom': 'preact/compat', 'react/jsx-runtime': 'preact/compat/jsx-runtime' }`. `render()` goes straight into the shadow root or a `div` in it.
- **SDK types:** since ticket 02, `apps/checkout/tsconfig.json` types `src/` with React for the Next.js pages. The SDK needs its own tsconfig, with `paths` mapping `react`, `react-dom` and `react/jsx-runtime` to Preact's, added to `typecheck`; exclude `src/sdk` from the main one. Do not alias in the main config. SDK component tests would need the same aliases, and `vitest.config.ts` includes only `*.test.ts`.
- **Console:** add the package to `transpilePackages`, and its two `COPY` lines to `apps/console/Dockerfile`. Draw into the shadow root with `createPortal`, attaching it in a callback ref as `host.shadowRoot ?? host.attachShadow(...)` (`hosts/shadow-root.tsx`). The server render has no cards; they appear on the client. Remove `pricing-table-preview.tsx`'s `--preview-*` tokens, `--font-preview` and the light/dark classes on the section: the card paints its own background and ignores the Console's theme.
- Relative imports in the package are extensionless; Turbopack, esbuild and tsc (`moduleResolution: bundler`) accept that.

### Measured sizes

esbuild 0.28.2 with the SDK's settings; gzip level 9 by Node (it reports today's SDK as 5973 B where the ticket 01 baseline run said 5950 B).

| Bundle                                                                   | Minified        | Gzip          |
| ------------------------------------------------------------------------ | --------------- | ------------- |
| Today's SDK                                                              | 15071 B         | 5973 B        |
| Today's SDK with `cards.ts` replaced by the shared card, Preact + compat | 33412 B         | 13331 B       |
| The same, Preact core only                                               | 28916 B         | 11494 B       |
| Card and a minimal host, Preact + compat                                 | 21562 B         | 8924 B        |
| Card and a minimal host, Preact core only                                | 17073 B         | 7061 B        |
| Card and a minimal host, React + react-dom                               | 228475 B        | 71331 B       |
| Of which the stylesheet string (all tokens + card)                       | 4119 B          | 1481 B        |
| Preact runtime alone (`render` + JSX), core / compat                     | 10935 / 15531 B | 4670 / 6544 B |

The "whole SDK" rows are estimates for 1.1.0: the checkout window is still today's hand-written code, and the card words are bundled twice.

Because the card uses only the JSX runtime, aliasing just `react/jsx-runtime` to `preact/jsx-runtime` passed all the same tests and saves 1.8 KB gzip. The spec says "through its React compatibility layer", so ticket 07 should keep compat unless the maintainer chooses the smaller build (**optional decision, not blocking**). Dropping unused tokens in the generator would save part of the 1.5 KB; not tried.

### "The card follows the SDK" against today's Console preview tests

Reading used: "keep checking the same things" means the same observable facts, with selectors and SDK wording following the card. Under it, **none of these needs a maintainer decision**. `tests/console-preview.test.tsx` shows the component tests rewritten this way and passing.

| Today's test expects                                                                               | Shared card                                                                                | Ticket 07 should                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listitem` named by Pricing Plan (component tests twice, `e2e/pricing-tables.spec.ts` lines 40-41) | `article` named by Pricing Plan                                                            | Query `article`. Do not wrap the SDK's cards in a list to suit the test: that changes what Customers' assistive technology reads. Order is still asserted by `aria-label`.   |
| `Đề xuất`                                                                                          | `Khuyên dùng`                                                                              | Update the string. Operators see the new word; the spec asks for it.                                                                                                         |
| Button `Tạm ngừng bán`, disabled                                                                   | Button keeps the button text (`Mua ngay`), disabled, with `Hiện chưa thể thanh toán` below | Assert both the disabled button and the note, so nothing is weakened.                                                                                                        |
| `Mua ngay` enabled                                                                                 | Same                                                                                       | Keep. Also assert it is not a tab stop.                                                                                                                                      |
| Two `Buy now` buttons (e2e)                                                                        | Same, both plans being active                                                              | Keep. An archived plan's button would now carry the same name.                                                                                                               |
| Region `Preview` with `data-theme`; `Recommended` inside it                                        | Same                                                                                       | Keep `section[aria-label=Preview][data-theme]` and the empty text "Pick a Pricing Plan to see its card." in the Console's light DOM, with only the cards in the shadow root. |
| `within(preview)` queries                                                                          | Testing Library does not enter shadow roots                                                | Add the helper (`tests/in-preview.ts`): given the region it queries inside the shadow root; given a card, that card. Playwright enters open shadow roots by itself.          |

Also changing, with no current test on it: description moves above price (add an assertion); prices use the SDK's `Intl` format (English shows `₫99,000`, not `99.000 ₫`); feature marks become `✓`/`✗` labelled in the table's language instead of lucide icons labelled in English; the preview takes the card's flex layout.

### Not tried

The checkout window in Preact; the checkout end-to-end suite against the new card; the real Console app (a minimal Next.js app stood in); `next dev`; browsers other than Chrome.

Preact is not yet a dependency of the repository: it was installed from the npm registry into the prototype folder only (11.2.0, the current `latest`).

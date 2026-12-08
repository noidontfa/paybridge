# Research: what to build the embedded SDK (`paybridge.js`) with

Date: 2026-12-05. Question: instead of framework-free TypeScript, can a framework or library build the SDK?

## Constraints

- Runs on other people's pages, so every byte and every global is imposed on them.
- Draws the price cards inline, in a Shadow DOM (embedded-checkout spec, story 45).
- The snippet, `/v1/paybridge.js`, callbacks and `paybridge:*` events stay unchanged.

## Sizes

| Item                                          | gzip                                      | Source                         |
| --------------------------------------------- | ----------------------------------------- | ------------------------------ |
| Current SDK, whole (15.1 KB minified)         | 5.9 KB                                    | measured, local esbuild 0.28.2 |
| React 19.3.1 + react-dom, rendering one `div` | 68.6 KB                                   | measured, same                 |
| Preact core                                   | about 3 KB (page gives no gzip qualifier) | https://preactjs.com/          |
| Lit                                           | about 5 KB, "minified and compressed"     | https://lit.dev/               |
| Svelte                                        | not verified                              |                                |

Preact and Lit totals with our code were not built; expect current size plus the runtime, less some DOM code.

## Options

- **Preact**: React-like JSX and hooks, renders into a shadow root. Same mental model as the Console. Console components are not drop-in: they rest on Base UI and Tailwind, and Base UI on `preact/compat` inside a shadow root was not verified.
- **Lit**: native custom elements, styles scoped to the shadow root, CSS custom properties inherit into it (https://lit.dev/docs/components/styles/). A second component model next to React.
- **Svelte custom elements**: supported with `customElement: true`; global styles do not apply inside (https://svelte.dev/docs/svelte/custom-elements). A third language in the repo.
- **React**: exact component reuse in principle, about 12 times today's whole SDK before our code.
- **zoid** (https://github.com/krakenjs/zoid): cross-domain iframe and popup plumbing, not UI. It would replace `shared/messages.ts` and the modal, which already work and are tested. Maintenance state not established.
- **Thin loader, cards in an iframe**: the cards become a page of the new Next.js app and use `packages/ui` directly. Needs iframe auto-height, a `frame-ancestors` policy for the new route and a second page load. Stripe's pricing table ships as a script plus a web component (https://docs.stripe.com/payments/checkout/pricing-table); the page does not say whether it renders in an iframe.

## Styling inside a Shadow DOM

- Tailwind v4 shadows and rings break in a shadow root because `@property` has no effect there. Workaround: copy the initial values onto `:host`, e.g. with a PostCSS step. No official fix stated as of the thread's latest replies: https://github.com/tailwindlabs/tailwindcss/discussions/16772
- `rem` resolves against the host page's root font size, even with `:host { all: initial }`. The Console tokens are in `rem`, so the SDK must convert them to `px`. (CSS behaviour; the current cards use `px`.)

## Recommendation

Preact with plain CSS in the shadow root, using design tokens generated from `packages/ui`. Choose the iframe-cards option instead only if exact component reuse on the cards matters more than load time and embed simplicity.

# The embedded SDK uses Preact and plain CSS, not the pages' React and Tailwind

The Console and the checkout app's pages are built with React, Next.js and Tailwind. The embedded SDK, which draws the price cards and opens the checkout window on an Organization's own website, is built with Preact and styled with plain CSS inside a Shadow DOM, sharing only the design tokens. The SDK is a cost we put on other people's pages, so its size matters: React and react-dom alone measured 68.6 KB gzipped, against 5.9 KB for the whole framework-free SDK at the time. Inside a Shadow DOM, Tailwind 4 needs workarounds, because browsers ignore its `@property` rules there and `rem` sizes follow the host page's base font size.

## Considered Options

- **React** (rejected): the same components everywhere, at many times the download.
- **Lit or Svelte** (rejected): small, but a second component model in the repository.
- **A small loader with the cards in an iframe from the Next.js app** (rejected): exact reuse of the pages' components, at the cost of iframe resizing, another framing policy and a slower first display.
- **Tailwind inside the Shadow DOM** (rejected): one way of styling everywhere, but it depends on build-time fixes that a Tailwind upgrade could break.
- **Preact with plain CSS** (chosen).

## Consequences

- The price card is written once and drawn by both Preact (SDK) and React (Console preview), so it must stay within what both do the same way, and it cannot use the Console's components.
- There are two ways of styling in the repository. A future reader should not "unify" the SDK onto React or Tailwind without revisiting the size and Shadow DOM reasons above.

# 01: Extract the shared UI package

**What to build:** the Console takes its theme and the components the checkout app will also use from a new shared UI package, and looks and behaves exactly as before. Spec: [../spec.md](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] A new shared UI package holds the theme (colours, radius, shadows, control sizes, focus indicator, type scale) and the shared components.
- [x] Only what both apps will use is moved; navigation, charts, data tables and other Console-only parts stay in the Console.
- [x] The theme is defined in one place.
- [x] The Console has no visible change.
- [x] The Console's unit, component and end-to-end tests, type check, lint and build pass.

## Answer

Done in `e7218d4` (`refactor(ui): extract the shared UI package from the Console`), merged into `feat/checkout-refactor` by `69a6310` without conflicts. At the merge, lint, type check, unit tests and build passed for the whole repo; end-to-end tests were not rerun there (the merged tree is identical to `e7218d4`).

`packages/ui` (`@paybridge/ui`) holds the theme and `cn`, `button`, `input`, `card` and `badge`. Everything else stays in the Console.

For later tickets:

- **Imports:** `@paybridge/ui/components/<button|input|card|badge>`, `@paybridge/ui/cn`, `@paybridge/ui/theme.css` (imports Tailwind and `tokens.css`; import it from the app's global stylesheet) and `@paybridge/ui/tokens.css` (the values as plain CSS, readable without Tailwind). No barrel file.
- **Consuming app:** depend on `@paybridge/ui` (`workspace:*`) and list it in `transpilePackages`, as it ships TypeScript and CSS source. It builds the CSS itself with Tailwind 4 (see `apps/console/postcss.config.mjs`); `theme.css` already points Tailwind at the package's components.
- **Font:** the app loads Lexend with `next/font` and `variable: '--font-inclusive'`, and puts the font's class on `<html>` (see `apps/console/src/app/layout.tsx`).
- **Dark theme:** the dark tokens apply only under the `.dark` class; nothing follows `prefers-color-scheme` by itself. A page that follows the device's setting has to set the class.
- **Outside Tailwind or a normal document:** `tokens.css` uses the selectors `:root` and `.dark` (a shadow root does not match `:root`), and its sizes are in `rem`, so they follow the host page's root font size.
- **Docker:** an image that builds a consuming app needs `COPY packages/ui/package.json packages/ui/package.json` in its manifests stage and `COPY packages/ui packages/ui` in its build stage (see `apps/console/Dockerfile`).
- **Adding components:** only what both apps use belongs in the package; change shared values and components there, never in a copy.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Structure

All app code lives in `src/`, and `@/*` maps to `./src/*`. The app root holds only config and the `e2e/` suites. Paths below are relative to `src/`.

- `app/`: routing only (pages, layouts, route handlers). No route groups. Pages import screens from `features/`.
- `features/<name>/`: one folder per product feature. Create only what has content:
  - `api.ts`: zod schemas, `z.infer` types and the endpoint functions (a feature with several API files uses `api/<name>.ts`)
  - `hooks/`: query keys and TanStack Query hooks (e.g. `hooks/queries.ts`)
  - `components/`: screens, columns, panels; tests sit next to their subject
  - `utils/`: pure rules and helpers
  - There is no `types.ts`; types come from the zod schemas.
- `components/`: UI shared inside the Console. `ui/` is shadcn (unchanged) for the components only the Console uses; those the checkout app uses too, and the theme, live in `packages/ui`; `layout/` is the app shell (once per screen), `shared/` holds reusable blocks used inside pages (`shared/data-table/` holds the table and its URL state).
- `services/`: the browser-to-BFF client (`request`, `ApiError`, pagination). `server/` is the opposite side: server-only BFF code (ADR 0004). Do not mix them.
- `lib/environment.ts` is the only thing in `lib/`. `utils/` has `format`, `decimal`. `hooks/` has shared hooks. `mocks/` is MSW (mock mode). `test/` has test helpers.
- `proxy.ts` and `instrumentation.ts` live at the top of `src/`. So does `mdx-components.tsx`: Next requires it there to find the MDX component map.
- Docs screenshot tooling lives in `e2e/docs-screenshots/` (run by hand, never in CI: `pnpm docs:screenshots` for the mock-mode shots, `pnpm docs:screenshots:all` to add the real-run Test Gateway shots once the real stack is up).
- `NEXT_PUBLIC_PAYBRIDGE_API_URL`, `NEXT_PUBLIC_PAYBRIDGE_API_DOCS_URL` and `NEXT_PUBLIC_PAYBRIDGE_MCP_URL` are deliberate public settings: the Docs guides (and, for the MCP address, a new Agent key) show them as links and in code samples for the reader's own server and agent. Everything else the Console reads from the environment stays server-side (see `.env.example`).
- `CONSOLE_REALTIME_URL` is read on the server at request time and handed to the page by the root layout; empty means polling only. Live views (`features/realtime`): `utils/live-views.ts` says which queries each kind of Realtime Update reads again, and those queries poll with `LIVE_REFETCH_INTERVAL_MS`.

Direction rule: `components/ui`, `components/shared`, `services/`, `utils/` and `lib/` never import from `features/`. `components/layout` and `app/` may. Features may import each other directly. Tests are exempt: a test in a shared folder may import feature vocabularies to check that shared code covers them (e.g. `components/shared/status-badges.test.ts`).

Design system: `@paybridge/ui` (in `packages/ui`) holds the theme, `cn` (`@paybridge/ui/cn`) and the components the checkout app also uses (`@paybridge/ui/components/button`). `app/globals.css` imports `@paybridge/ui/theme.css` and adds only Console-only theme parts. Change a shared value or component in the package, never with a copy here.

Price cards: `@paybridge/price-card` (in `packages/price-card`) is the card the checkout app's SDK draws on Organizations' pages; the Pricing Table preview draws it inside a Shadow DOM, which Testing Library queries through `test/in-preview`. Change the card in the package; keep it free of Console components, Tailwind and hooks (ADR 0016).

No barrel files: import from the file that defines the thing (`@/features/payments/api`), never from an `index.ts`.

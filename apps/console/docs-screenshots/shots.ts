/**
 * The docs screenshot list: the single place that says which Console screens
 * are photographed. Regenerate every image with `pnpm docs:screenshots`
 * (apps/console); images land in `public/docs/<name>.png`.
 *
 * To add a screenshot, append one entry and run the command:
 *   - `name`   kebab-case; the image is `/docs/<name>.png` in MDX `<Screenshot src=...>`
 *   - `route`  the Console route to open (mock mode, Live data unless `mode: 'test'`)
 *   - `setup`  optional: get the screen into the state to show (click, fill, create
 *              sample data through `page.request.post('/api/bff/internal/...')`).
 *              Use sample data and placeholder keys only; never type a real secret.
 *   - `mode`   optional, default `live`. In mock mode the Test store starts empty.
 *   - `locator` optional: photograph only this element instead of the page.
 *
 * Every shot runs in a fresh browser context at one viewport, in light mode, so
 * shots do not leak state into each other. Shots that create data must create
 * what they need themselves in `setup`.
 */
import type { Locator, Page } from '@playwright/test';

export interface Shot {
  name: string;
  route: string;
  mode?: 'live' | 'test';
  setup?: (page: Page) => Promise<void>;
  locator?: (page: Page) => Locator;
}

/** One viewport for every image, so they sit together in the docs. */
export const VIEWPORT = { width: 1280, height: 800 } as const;

export function shotFile(shot: Pick<Shot, 'name'>): string {
  return `${shot.name}.png`;
}

export const SHOTS: readonly Shot[] = [
  // Docs overview: the Console's own landing screen.
  {
    name: 'console-overview',
    route: '/',
    setup: async (page) => {
      await page.getByRole('heading', { level: 1 }).first().waitFor();
    },
  },
  // Generic screens, enough to prove the pipeline; later tickets append theirs.
  { name: 'payments-list', route: '/payments' },
  { name: 'gateways', route: '/gateways' },
  // Reference: Payments and Developers sections.
  { name: 'exceptions-list', route: '/exceptions' },
  { name: 'callbacks', route: '/callbacks' },
  { name: 'webhook-deliveries', route: '/webhooks/deliveries' },
  { name: 'events', route: '/events' },
  { name: 'audit-log', route: '/audit-log' },
];

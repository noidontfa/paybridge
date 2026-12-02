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
import { quickstartShots } from './quickstart-shots';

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
  // Quickstart (docs-screenshots/quickstart-shots.ts)
  ...quickstartShots,

  // Reference: Checkout and Settings (ticket 06).
  { name: 'reference-pricing-plans', route: '/pricing-plans' },
  { name: 'reference-pricing-tables', route: '/pricing-tables' },
  { name: 'reference-users', route: '/settings/users' },
  { name: 'reference-invitations', route: '/settings/invitations' },
  {
    name: 'reference-api-keys',
    route: '/settings/api-keys',
    setup: async (page) => {
      await page.getByLabel('Label').fill('Billing system');
      await page.getByRole('button', { name: 'Create API Key' }).click();
      await page.getByRole('status', { name: 'New API Key' }).waitFor();
    },
  },
  {
    name: 'reference-publishable-keys',
    route: '/settings/publishable-keys',
    mode: 'test',
    setup: async (page) => {
      await page.request.post('/api/bff/internal/publishable-keys', {
        data: { label: 'Landing page', allowedOrigins: ['https://shop.example.com', 'http://localhost:5175'] },
      });
      await page.reload();
      await page.getByText('Landing page').first().waitFor();
    },
  },
  {
    name: 'reference-gateway-connections',
    route: '/settings/gateway-connections',
    setup: async (page) => {
      // Placeholder credentials only: the Console never shows them again.
      await page.getByLabel('Secret key').fill('sk_test_placeholder');
      await page.getByLabel('Webhook signing secret').fill('whsec_placeholder');
      await page.getByLabel('Publishable key').fill('pk_test_placeholder');
      await page.getByRole('button', { name: 'Connect', exact: true }).click();
      await page.getByText('Credentials set:').first().waitFor();
    },
  },
  {
    name: 'reference-webhook-endpoints',
    route: '/settings/webhook-endpoints',
    mode: 'test',
    setup: async (page) => {
      await page.request.post('/api/bff/internal/webhook-endpoints', {
        data: { url: 'http://localhost:5175/webhooks', eventKinds: ['payment.created', 'payment.succeeded'] },
      });
      await page.reload();
      await page.getByText('http://localhost:5175/webhooks').first().waitFor();
    },
  },
  // Go-live guide (ticket 08).
  { name: 'go-live-gateway-connections', route: '/settings/gateway-connections' },
  {
    name: 'go-live-api-key',
    route: '/settings/api-keys',
    setup: async (page) => {
      await page.getByLabel('Label').fill('Production server');
      await page.getByRole('button', { name: /create/i }).click();
      await page.getByRole('status', { name: 'New API Key' }).waitFor();
    },
  },
  {
    name: 'go-live-publishable-key',
    route: '/settings/publishable-keys',
    setup: async (page) => {
      const created = await page.request.post('/api/bff/internal/publishable-keys', {
        data: { label: 'Production website', allowedOrigins: ['https://shop.example.com'] },
      });
      if (!created.ok()) throw new Error(`could not create the sample Publishable Key: ${created.status()}`);
      await page.reload();
      await page.getByText('Production website').first().waitFor();
    },
  },
  {
    name: 'go-live-copy-to-live',
    route: '/pricing-plans',
    mode: 'test',
    setup: async (page) => {
      const created = await page.request.post('/api/bff/internal/pricing-plans', {
        data: {
          name: 'Pro',
          description: 'For growing teams',
          features: [{ text: 'Unlimited projects', included: true }],
          amount: '299000',
          allowedGatewayIds: [],
          successUrl: null,
          cancelUrl: null,
          expiryMinutes: 30,
        },
      });
      if (!created.ok()) throw new Error(`could not create the sample Pricing Plan: ${created.status()}`);
      const { id } = (await created.json()) as { id: string };
      await page.goto(`/pricing-plans/${id}`);
      await page.getByRole('region', { name: 'Copy to Live' }).waitFor();
    },
    locator: (page) => page.getByRole('region', { name: 'Copy to Live' }),
  },
  // Reference: Payments and Developers sections.
  { name: 'exceptions-list', route: '/exceptions' },
  { name: 'callbacks', route: '/callbacks' },
  { name: 'webhook-deliveries', route: '/webhooks/deliveries' },
  { name: 'events', route: '/events' },
  { name: 'audit-log', route: '/audit-log' },
  // Platform reference (Super Admin screens).
  { name: 'platform-organizations', route: '/platform/organizations' },
  { name: 'platform-super-admins', route: '/platform/super-admins' },
];


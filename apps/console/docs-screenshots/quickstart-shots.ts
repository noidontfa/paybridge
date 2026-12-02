/**
 * Screenshots for the Quickstart, in Test Mode with sample data. The three
 * Test Gateway images are not here: that page is served by the checkout app, so
 * `test-gateway-real-run.ts` takes them from a real run, and so the Gateway Connections
 * picture too (mock mode has no Test Gateway connection).
 */
import type { Page } from '@playwright/test';
import type { Shot } from './shots';

const ORIGIN = 'http://localhost:5175';

async function post<T>(page: Page, path: string, data: unknown): Promise<T> {
  const response = await page.request.post(`/api/bff/internal/${path}`, { data });
  if (!response.ok()) throw new Error(`POST ${path} failed: ${response.status()}`);
  return (await response.json()) as T;
}

const planInput = (name: string, amount: string, description: string) => ({
  name,
  description,
  features: [
    { text: '1 project', included: true },
    { text: 'Email support', included: true },
  ],
  amount,
  allowedGatewayIds: [],
  successUrl: null,
  cancelUrl: null,
  expiryMinutes: 30,
});

/** Two Test Pricing Plans, a Publishable Key and a Pricing Table that uses them. */
async function createCheckout(page: Page) {
  const basic = await post<{ id: string }>(page, 'pricing-plans', planInput('Basic', '99000', 'For individuals getting started.'));
  const pro = await post<{ id: string }>(page, 'pricing-plans', planInput('Pro', '299000', 'For growing teams.'));
  const key = await post<{ id: string }>(page, 'publishable-keys', { label: 'Sample shop', allowedOrigins: [ORIGIN] });
  const table = await post<{ id: string }>(page, 'pricing-tables', {
    name: 'Sample shop pricing',
    planIds: [basic.id, pro.id],
    recommendedPlanId: pro.id,
    mainColor: '#4f46e5',
    theme: 'light',
    language: 'en',
    buttonText: 'Buy now',
  });
  return { key, table };
}

export const quickstartShots: readonly Shot[] = [
  { name: 'quickstart-test-mode', route: '/payments', mode: 'test' },
  {
    name: 'quickstart-pricing-plan',
    route: '/pricing-plans/new',
    mode: 'test',
    setup: async (page) => {
      const form = page.getByRole('form', { name: 'Pricing Plan' });
      await form.getByLabel('Name', { exact: true }).fill('Basic');
      await form.getByLabel('Description').fill('For individuals getting started.');
      await form.getByLabel('Amount (VND)').fill('99000');
      await form.getByRole('button', { name: 'Add feature' }).click();
      await form.getByLabel('Feature 1', { exact: true }).fill('1 project');
    },
  },
  {
    name: 'quickstart-pricing-table',
    route: '/pricing-tables/new',
    mode: 'test',
    setup: async (page) => {
      await post(page, 'pricing-plans', planInput('Basic', '99000', 'For individuals getting started.'));
      await post(page, 'pricing-plans', planInput('Pro', '299000', 'For growing teams.'));
      await page.reload();
      await page.waitForLoadState('networkidle');
      const form = page.getByRole('form', { name: 'Pricing Table' });
      await form.getByLabel('Name', { exact: true }).fill('Sample shop pricing');
      await form.getByRole('checkbox', { name: /^Basic/ }).check();
      await form.getByRole('checkbox', { name: /^Pro/ }).check();
      await form.getByLabel('Recommended').selectOption({ label: 'Pro' });
    },
  },
  {
    name: 'quickstart-publishable-key',
    route: '/settings/publishable-keys',
    mode: 'test',
    setup: async (page) => {
      const form = page.getByRole('form', { name: 'Create Publishable Key' });
      await form.getByLabel('Label').fill('Sample shop');
      await form.getByLabel('Allowed origins').fill(ORIGIN);
      await form.getByRole('button', { name: 'Create Publishable Key' }).click();
      await page.getByRole('row').filter({ hasText: 'Sample shop' }).getByRole('code').waitFor();
    },
  },
  {
    name: 'quickstart-snippet',
    route: '/pricing-tables',
    mode: 'test',
    setup: async (page) => {
      const { key, table } = await createCheckout(page);
      await page.goto(`/pricing-tables/${table.id}`);
      await page.waitForLoadState('networkidle');
      await page.getByRole('region', { name: 'Embed' }).getByRole('combobox', { name: 'Publishable Key' }).selectOption(key.id);
    },
    locator: (page) => page.getByRole('region', { name: 'Embed' }),
  },
  {
    name: 'quickstart-webhook-endpoint',
    route: '/settings/webhook-endpoints',
    mode: 'test',
    setup: async (page) => {
      const form = page.getByRole('form', { name: 'Add Webhook Endpoint' });
      await form.getByLabel('URL').fill('http://localhost:5175/webhooks');
      await form.getByRole('button', { name: 'Add endpoint' }).click();
      await page.getByRole('status', { name: 'New signing secret' }).waitFor();
    },
  },
  { name: 'quickstart-webhook-deliveries', route: '/webhooks/deliveries' },
];

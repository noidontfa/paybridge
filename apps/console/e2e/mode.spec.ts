import { expect, test, type BrowserContext } from '@playwright/test';
import { queryPayments } from '../src/mocks/payments-list';
import { createSeededStore } from '../src/mocks/seed';

// The Mode toggle (ADR 0011). In mock mode the Live store holds the seeded
// sample data and the Test store starts empty, so a Live record seen in Test
// Mode means a page read the wrong Mode.
const store = createSeededStore();
const newestPayment = queryPayments(store, new URLSearchParams('limit=20')).items[0]!;

const setMode = (context: BrowserContext, mode: 'live' | 'test', baseURL: string | undefined) =>
  context.addCookies([{ name: 'pb_mode', value: mode, url: baseURL! }]);

test('switches the whole Console to Test and back, with a banner while in Test', async ({ page }) => {
  await page.goto('/payments');
  const toggle = page.getByRole('switch', { name: 'Test mode' });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('link', { name: newestPayment.upstreamReference })).toBeVisible();
  await expect(page.getByText(/^Test data/)).toHaveCount(0);

  await toggle.click();
  await expect(page.getByRole('switch', { name: 'Test mode' })).toBeChecked();
  await expect(page.getByRole('status').filter({ hasText: 'Test data' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('link', { name: newestPayment.upstreamReference })).toHaveCount(0);

  // The choice is remembered across pages.
  await page.goto('/pricing-plans');
  await expect(page.getByRole('status').filter({ hasText: 'Test data' })).toBeVisible();

  await page.getByRole('switch', { name: 'Test mode' }).click();
  await expect(page.getByRole('switch', { name: 'Test mode' })).not.toBeChecked();
  await expect(page.getByText(/^Test data/)).toHaveCount(0);
});

/** Each page with a Live record from the seed that Test Mode must not show. */
const PAGES: { path: string; live: string }[] = [
  { path: '/payments', live: newestPayment.upstreamReference },
  { path: '/pricing-plans', live: 'Basic' },
  { path: '/pricing-tables', live: 'Home page pricing' },
  { path: '/settings/webhook-endpoints', live: store.webhookEndpoints[0]!.url },
  { path: '/webhooks/deliveries', live: store.webhookEndpoints[0]!.url },
];

for (const { path, live } of PAGES) {
  test(`${path} never shows Live data in Test Mode`, async ({ page, context, baseURL }) => {
    await setMode(context, 'live', baseURL);
    await page.goto(path);
    // Attached, not visible: on Deliveries the endpoint is an option of a filter.
    await expect(page.getByText(live, { exact: true }).first()).toBeAttached();

    await setMode(context, 'test', baseURL);
    await page.goto(path);
    await expect(page.getByRole('status').filter({ hasText: 'Test data' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(live, { exact: true })).toHaveCount(0);
  });
}

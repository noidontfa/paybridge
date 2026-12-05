import { expect, test, type Page } from '@playwright/test';
import { ALLOWED_HOST, SEED } from './env.js';
import { startWebhookReceiver, verifies, type WebhookReceiver } from './webhooks.js';

// Ticket 06 (Test Mode): a Customer pays a Test Mode Embedded Checkout with
// PayBridge's own Test Gateway. The checkout sends the whole tab to the Test
// Gateway's simulator page (`/test-gateway/<attemptKey>` on the checkout
// app), the tester chooses "Paid", the Payment succeeds, the Customer lands on
// the success URL, and the Organization's Webhook Endpoint receives the signed
// `payment.succeeded` event, in Test Mode, exactly as from a real gateway.
//
// The seed's Webhook Endpoint is http://localhost:9998/webhooks; this test
// listens there. Other tests' Payments are delivered there too, so it looks
// only for its own Payment.

const WEBHOOK_PORT = 9998;

let receiver: WebhookReceiver;

// One worker for the whole file: only one test run can listen on the port.
test.describe.configure({ mode: 'default' });

test.beforeAll(async () => {
  receiver = await startWebhookReceiver(WEBHOOK_PORT);
});
test.afterAll(() => receiver.close());
test.beforeEach(() => receiver.clear());

/** Buys Basic with the Test Gateway, up to its simulator page; resolves to the Payment's id. */
async function goToSimulator(page: Page, hostPage: string): Promise<string> {
  await page.goto(hostPage);
  await page.locator(`[data-plan-id="${SEED.plans.basic}"]`).getByRole('button', { name: 'Mua ngay' }).click();

  const frame = page.frameLocator('[data-paybridge-modal] iframe');
  const attemptRequest = page.waitForRequest(
    (r) => r.method() === 'POST' && /\/api\/checkout\/payments\/[^/]+\/attempts$/.test(r.url()),
  );
  await frame.getByRole('button', { name: 'Test Gateway' }).click();
  const paymentId = /\/payments\/([^/]+)\/attempts$/.exec((await attemptRequest).url())![1]!;

  // The whole tab goes to the simulator page on the checkout app.
  await page.waitForURL(/\/test-gateway\/[0-9a-f-]{36}$/);
  return paymentId;
}

test('pays through the Test Gateway simulator page and the Webhook Endpoint receives the event', async ({ page }) => {
  const success = `${ALLOWED_HOST}/thanks`;
  const paymentId = await goToSimulator(page, `/?successUrl=${encodeURIComponent(success)}`);
  await expect(page.getByRole('heading', { name: 'Test Gateway' })).toBeVisible();
  await expect(page.getByText('Test data: no money moves')).toBeVisible();
  await expect(page.getByTestId('amount')).toHaveText('99,000 VND');

  await page.getByTestId('outcome-PAID').click();

  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({ timeout: 20_000 });
  await page.waitForURL(`${success}?paymentId=${paymentId}`, { timeout: 20_000 });

  const delivery = await receiver.succeededEvent(paymentId);
  expect(delivery.path).toBe('/webhooks');
  expect(JSON.parse(delivery.body)).toMatchObject({
    type: 'payment.succeeded',
    mode: 'test',
    data: { paymentId, status: 'SUCCEEDED', gatewayId: 'test' },
  });
  expect(verifies(SEED.webhookSecret, delivery.headers['paybridge-signature'] as string, delivery.body)).toBe(true);
});

test('completes a payment with scripting turned off', async ({ page, browser }) => {
  const paymentId = await goToSimulator(page, '/');
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const simulator = await context.newPage();
    await simulator.goto(page.url());
    await expect(simulator.getByTestId('amount')).toHaveText('99,000 VND');

    const posted = simulator.waitForResponse((r) => r.request().method() === 'POST');
    await simulator.getByTestId('outcome-PAID').click();

    expect((await posted).status()).toBe(303);
    await simulator.waitForURL(/\/return\?/);
    const delivery = await receiver.succeededEvent(paymentId);
    expect(JSON.parse(delivery.body)).toMatchObject({ data: { paymentId, status: 'SUCCEEDED' } });
  } finally {
    await context.close();
  }
});

for (const [colorScheme, background] of [
  ['light', 'rgb(255, 255, 255)'],
  ['dark', 'rgb(11, 17, 32)'],
] as const) {
  test(`has the design system's look on a ${colorScheme} device`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await goToSimulator(page, '/');
    const blocked: string[] = [];
    page.on('console', (message) => {
      // The browser asks for a favicon by itself; the policy has never allowed images.
      const text = message.text();
      if (text.includes('Content Security Policy') && !text.includes('favicon')) blocked.push(text);
    });
    await page.reload();

    await expect(page.locator('body')).toHaveCSS('background-color', background);
    await expect(page.getByRole('heading', { name: 'Test Gateway' })).toHaveCSS('font-family', /^"?Lexend/);
    const lexendLoaded = () =>
      page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].some((f) => f.family.includes('Lexend') && f.status === 'loaded');
      });
    expect(await lexendLoaded()).toBe(true);
    expect(blocked).toEqual([]);
  });
}

import { createHmac } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { ALLOWED_HOST, SEED } from './env.js';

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

interface Received {
  readonly path: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

let receiver: Server;
let received: Received[] = [];

test.beforeAll(async () => {
  receiver = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
      res.end('ok');
    });
  });
  // Both IPv4 and IPv6 `localhost`, whichever the API resolves.
  await new Promise<void>((resolve, reject) => {
    receiver.once('error', reject);
    receiver.listen(WEBHOOK_PORT, resolve);
  });
});
test.afterAll(async () => {
  receiver.closeAllConnections();
  await new Promise((resolve) => receiver.close(resolve));
});
test.beforeEach(() => {
  received = [];
});

/** A receiver's signature check, written from the documented scheme. */
function verifies(secret: string, header: string, body: string): boolean {
  const parts = header.split(',');
  const t = parts.find((p) => p.startsWith('t='))?.slice(2);
  const expected = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return parts.some((p) => p === `v1=${expected}`);
}

test('pays through the Test Gateway simulator page and the Webhook Endpoint receives the event', async ({ page }) => {
  const success = `${ALLOWED_HOST}/thanks`;
  await page.goto(`/?successUrl=${encodeURIComponent(success)}`);
  await page.locator(`[data-plan-id="${SEED.plans.basic}"]`).getByRole('button', { name: 'Mua ngay' }).click();

  const frame = page.frameLocator('[data-paybridge-modal] iframe');
  const attemptRequest = page.waitForRequest(
    (r) => r.method() === 'POST' && /\/api\/checkout\/payments\/[^/]+\/attempts$/.test(r.url()),
  );
  await frame.getByRole('button', { name: 'Test Gateway' }).click();
  const paymentId = /\/payments\/([^/]+)\/attempts$/.exec((await attemptRequest).url())![1]!;

  // The whole tab goes to the simulator page on the checkout app.
  await page.waitForURL(/\/test-gateway\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Test Gateway' })).toBeVisible();
  await expect(page.getByText('Test data: no money moves')).toBeVisible();
  await expect(page.getByTestId('amount')).toHaveText('99,000 VND');

  await page.getByTestId('outcome-PAID').click();

  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({ timeout: 20_000 });
  await page.waitForURL(`${success}?paymentId=${paymentId}`, { timeout: 20_000 });

  const succeeded = () =>
    received.find((r) => r.body.includes(paymentId) && r.body.includes('"payment.succeeded"'));
  await expect.poll(() => succeeded() !== undefined, { timeout: 30_000 }).toBe(true);
  const delivery = succeeded()!;
  expect(delivery.path).toBe('/webhooks');
  expect(JSON.parse(delivery.body)).toMatchObject({
    type: 'payment.succeeded',
    mode: 'test',
    data: { paymentId, status: 'SUCCEEDED', gatewayId: 'test' },
  });
  expect(verifies(SEED.webhookSecret, delivery.headers['paybridge-signature'] as string, delivery.body)).toBe(true);
});

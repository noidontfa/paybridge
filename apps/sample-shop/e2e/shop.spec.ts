import { expect, test, type Page } from '@playwright/test';

// A Customer, signed in as demo-user-1, picks a Pricing Plan in the shop,
// pays in the Test Gateway simulator and lands on the shop's /result page,
// which shows what the shop's server knows: the Payment's status read with the
// API Key, the Webhooks received for it, and the unlock.

async function payWith(page: Page, outcome: 'PAID' | 'DECLINED'): Promise<string> {
  await page.goto('/');
  await expect(page.getByText('Signed in as demo-user-1')).toBeVisible();
  await page.getByRole('button', { name: /Mua ngay|Buy now/ }).first().click();

  const frame = page.frameLocator('[data-paybridge-modal] iframe');
  const attemptRequest = page.waitForRequest(
    (r) => r.method() === 'POST' && /\/api\/checkout\/payments\/[^/]+\/attempts$/.test(r.url()),
  );
  await frame.getByRole('button', { name: 'Test Gateway' }).click();
  const paymentId = /\/payments\/([^/]+)\/attempts$/.exec((await attemptRequest).url())![1]!;

  await page.waitForURL(/\/test-gateway\/[0-9a-f-]{36}$/);
  await page.getByTestId(`outcome-${outcome}`).click();

  // PayBridge's /return page forwards to the shop's /result with the Payment id.
  await page.waitForURL(`/result?paymentId=${paymentId}`, { timeout: 30_000 });
  return paymentId;
}

test('paid: the result page shows the Payment succeeded, the verified Webhook and the unlock', async ({ page }) => {
  const paymentId = await payWith(page, 'PAID');

  await expect(page.getByTestId('payment-status')).toHaveText('SUCCEEDED');
  await expect(page.getByText('Source of truth')).toBeVisible();
  const succeeded = page.getByTestId('webhook').filter({ hasText: 'payment.succeeded' }).first();
  await expect(succeeded).toBeVisible({ timeout: 30_000 });
  await expect(succeeded.getByTestId('webhook-verified')).toHaveText('verified');
  await expect(page.getByTestId('unlock')).toHaveText('Plan unlocked for demo-user-1');

  // The page never received the API Key.
  expect(await page.content()).not.toContain('pb_test_');
  const json = await (await page.request.get(`/api/result?paymentId=${paymentId}`)).text();
  expect(json).not.toContain('pb_test_');
});

test('paying again for the same Pricing Plan shows the unlock for the second Payment too', async ({ page }) => {
  // The first test may already have unlocked this plan for demo-user-1: the
  // grant happens once, but every Payment that succeeded shows it.
  await payWith(page, 'PAID');
  await expect(page.getByTestId('unlock')).toHaveText('Plan unlocked for demo-user-1', { timeout: 30_000 });

  const second = await payWith(page, 'PAID');
  await expect(page.getByTestId('payment-status')).toHaveText('SUCCEEDED');
  await expect(page.getByTestId('webhook').filter({ hasText: 'payment.succeeded' }).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId('unlock')).toHaveText('Plan unlocked for demo-user-1');
  expect(page.url()).toContain(second);
});

test('declined: no unlock and no payment.succeeded; a forged delivery is listed as refused', async ({ page }) => {
  // Anyone can post to /webhooks. Without a valid signature, it is refused.
  const forged = await page.request.post('/webhooks', {
    headers: { 'paybridge-signature': 't=1,v1=00', 'content-type': 'application/json' },
    data: JSON.stringify({ id: 'evt_forged', type: 'payment.succeeded', mode: 'test', data: { paymentId: 'x' } }),
  });
  expect(forged.status()).toBe(400);

  await payWith(page, 'DECLINED');

  await expect(page.getByTestId('payment-status')).toHaveText('PENDING');
  // The page has polled at least once more after the Payment's first Webhook could arrive.
  await expect(page.getByTestId('webhook').filter({ hasText: 'payment.created' }).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId('webhook').filter({ hasText: 'payment.succeeded' })).toHaveCount(0);
  await expect(page.getByTestId('unlock')).toHaveText('Nothing unlocked');
  await expect(
    page.getByTestId('refused').filter({ hasText: 'timestamp outside the five-minute tolerance' }).first(),
  ).toBeVisible();
});

test('a missing or unknown paymentId shows a plain message', async ({ page }) => {
  await page.goto('/result');
  await expect(page.getByText('No Payment to show')).toBeVisible();
  await page.goto('/result?paymentId=00000000-0000-4000-8000-000000000000');
  await expect(page.getByText('No Payment to show')).toBeVisible();
});

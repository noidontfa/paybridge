import { createHmac } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { ALLOWED_HOST, API_URL, CHECKOUT_URL, SEED } from './env.js';

// Ticket 10: paying with a gateway that leaves the site. The fake gateway's
// NextAction is a redirect to https://fake-gateway.test/pay/<attemptKey>,
// which does not exist: the test stubs that page, pays (or gives up) as the
// gateway would with a signed callback, and then sends the browser to the
// return URL the checkout gave the gateway, as a gateway does.
//
// Seed: Basic has no return URLs; Pro has https://shop.example/thanks and
// https://shop.example/pricing.
//
// Wherever the return page forwards, it adds `?paymentId=<id>` so the
// Organization's page knows which Payment to read.

const GATEWAY_PAGE = /^https:\/\/fake-gateway\.test\/pay\//;

test.beforeEach(async ({ page }) => {
  await page.route('https://fake-gateway.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Fake gateway</title><h1>Fake gateway pay page</h1>',
    }),
  );
  await page.route('https://shop.example/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Plan page</title>' }),
  );
});

/**
 * Buys a plan with the fake (redirect) gateway from the host page at `path`
 * and returns the attempt key, the return URL the checkout gave it and the
 * Payment id, once the whole tab is on the gateway's page.
 */
async function leaveForGateway(
  page: Page,
  planId: string,
  path = '/',
): Promise<{ attemptKey: string; returnUrl: string; paymentId: string }> {
  await page.goto(path);
  await page.locator(`[data-plan-id="${planId}"]`).getByRole('button', { name: 'Mua ngay' }).click();
  const frame = page.frameLocator('[data-paybridge-modal] iframe');
  const attemptRequest = page.waitForRequest(
    (r) => r.method() === 'POST' && /\/api\/checkout\/payments\/[^/]+\/attempts$/.test(r.url()),
  );
  await frame.getByRole('button', { name: 'Fake gateway' }).click();
  const request = await attemptRequest;
  const { returnUrl } = request.postDataJSON() as { returnUrl: string };
  const paymentId = /\/payments\/([^/]+)\/attempts$/.exec(request.url())![1]!;

  await page.waitForURL(GATEWAY_PAGE);
  await expect(page.getByRole('heading', { name: 'Fake gateway pay page' })).toBeVisible();
  const attemptKey = new URL(page.url()).pathname.split('/').pop()!;
  return { attemptKey, returnUrl, paymentId };
}

/** The gateway's signed callback for the attempt. */
async function gatewayCallback(attemptKey: string, status: 'SUCCEEDED' | 'FAILED', amount: string | null) {
  const body = JSON.stringify({ attemptKey, status, amount });
  const signature = createHmac('sha256', SEED.fakeSecret).update(body).digest('hex');
  const res = await fetch(`${API_URL}/api/webhooks/fake/${SEED.connections.fake}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-fake-signature': signature },
    body,
  });
  expect(res.ok).toBe(true);
}

/** The gateway sends the browser back, adding its own parameters as gateways do. */
async function comeBack(page: Page, returnUrl: string, gatewayParams: Record<string, string>) {
  const url = new URL(returnUrl);
  for (const [name, value] of Object.entries(gatewayParams)) url.searchParams.set(name, value);
  await page.goto(url.toString());
}

test('pays by redirect and lands on the snippet\'s success URL', async ({ page }) => {
  const success = `${ALLOWED_HOST}/thanks`;
  const cancel = `${ALLOWED_HOST}/sorry`;
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(
    page,
    SEED.plans.basic,
    `/?successUrl=${encodeURIComponent(success)}&cancelUrl=${encodeURIComponent(cancel)}`,
  );
  expect(returnUrl.startsWith(`${CHECKOUT_URL}/return?`)).toBe(true);

  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  await comeBack(page, returnUrl, { vnp_ResponseCode: '00' });

  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({
    timeout: 20_000,
  });
  await page.waitForURL(`${success}?paymentId=${paymentId}`);
  await expect(page.getByRole('heading', { name: 'Shop thanks' })).toBeVisible();
});

test('uses the Pricing Plan\'s success URL when the snippet sets none', async ({ page }) => {
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(page, SEED.plans.pro);

  await gatewayCallback(attemptKey, 'SUCCEEDED', '299000');
  await comeBack(page, returnUrl, {});

  await page.waitForURL(`https://shop.example/thanks?paymentId=${paymentId}`, { timeout: 20_000 });
});

test('falls back to the host page the Customer started from', async ({ page }) => {
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(page, SEED.plans.basic, '/?lang=vi&from=pricing');

  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  await comeBack(page, returnUrl, {});

  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible({
    timeout: 20_000,
  });
  await page.waitForURL(`${ALLOWED_HOST}/?lang=vi&from=pricing&paymentId=${paymentId}`);
  await expect(page.locator('[data-plan-id]').first()).toBeVisible();
});

test('sends a Customer who gave up at the gateway to the cancel URL', async ({ page }) => {
  const cancel = `${ALLOWED_HOST}/sorry`;
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(
    page,
    SEED.plans.basic,
    `/?cancelUrl=${encodeURIComponent(cancel)}`,
  );

  await gatewayCallback(attemptKey, 'FAILED', null);
  await comeBack(page, returnUrl, { vnp_ResponseCode: '24' });

  await expect(page.getByRole('heading', { name: 'Thanh toán chưa hoàn tất' })).toBeVisible({
    timeout: 20_000,
  });
  await page.waitForURL(`${cancel}?paymentId=${paymentId}`);
});

test('uses the Pricing Plan\'s cancel URL when the snippet sets none', async ({ page }) => {
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(page, SEED.plans.pro);

  await gatewayCallback(attemptKey, 'FAILED', null);
  await comeBack(page, returnUrl, {});

  await page.waitForURL(`https://shop.example/pricing?paymentId=${paymentId}`, { timeout: 20_000 });
});

test('does not take the gateway\'s parameters as proof of payment', async ({ page }) => {
  const success = `${ALLOWED_HOST}/thanks`;
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(
    page,
    SEED.plans.basic,
    `/?successUrl=${encodeURIComponent(success)}`,
  );

  // The gateway says "paid" in the URL, but no callback has arrived.
  await comeBack(page, returnUrl, { vnp_ResponseCode: '00', status: 'SUCCEEDED', paid: 'true' });

  await expect(page.getByRole('heading', { name: 'Thanh toán đang được xử lý' })).toBeVisible();
  await page.waitForTimeout(3_000);
  expect(page.url().startsWith(`${CHECKOUT_URL}/return?`)).toBe(true);

  // Once the API says it succeeded, the page moves on by itself.
  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  await page.waitForURL(`${success}?paymentId=${paymentId}`, { timeout: 20_000 });
});

test('keeps the return URL short however long the host page URL is', async ({ page }) => {
  const path = `/?from=pricing&campaign=${'x'.repeat(3000)}`;
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(page, SEED.plans.basic, path);
  // Within the API's 2048-character cap, and far below it.
  expect(returnUrl.length).toBeLessThan(512);

  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  await comeBack(page, returnUrl, {});

  await page.waitForURL(`${ALLOWED_HOST}${path}&paymentId=${paymentId}`, { timeout: 20_000 });
});

test('sends nobody anywhere from a return URL with a forged host origin', async ({ page }) => {
  const { attemptKey, returnUrl } = await leaveForGateway(page, SEED.plans.basic, '/?from=pricing');
  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');

  const forged = new URL(returnUrl);
  forged.searchParams.set('origin', 'https://evil.example');
  await page.goto(forged.toString());

  await expect(page.getByTestId('unavailable')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(3_000);
  expect(page.url().startsWith(`${CHECKOUT_URL}/return?`)).toBe(true);
});

test('shows the outcome in the Pricing Table\'s language, theme and main colour, in Lexend', async ({ page }) => {
  const { attemptKey, returnUrl } = await leaveForGateway(page, SEED.plans.basic);
  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  await comeBack(page, returnUrl, {});

  const heading = page.getByRole('heading', { name: 'Thanh toán thành công' });
  await expect(heading).toBeVisible({ timeout: 20_000 });
  const forward = page.getByTestId('forward');
  await expect(forward).toHaveText('Tiếp tục');
  await expect(forward).toHaveCSS('background-color', 'rgb(79, 70, 229)');
  await expect(forward).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(heading).toHaveCSS('font-family', /Lexend/);
  const fontLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((f) => f.family.includes('Lexend') && f.status === 'loaded');
  });
  expect(fontLoaded).toBe(true);
});

test('takes a dark theme, and fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { attemptKey, returnUrl } = await leaveForGateway(page, SEED.plans.basic);
  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  // The seed's Pricing Table is light: the same link, as a dark table gives it.
  const dark = new URL(returnUrl);
  dark.searchParams.set('theme', 'dark');
  await page.goto(dark.toString());

  await expect(page.getByTestId('forward')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(11, 17, 32)');
  await expect(page.getByRole('heading')).toHaveCSS('color', 'rgb(248, 250, 252)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('still works from a return URL of a Payment opened before the release', async ({ page }) => {
  const success = `${ALLOWED_HOST}/thanks`;
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(
    page,
    SEED.plans.basic,
    `/?successUrl=${encodeURIComponent(success)}`,
  );
  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  const old = new URL(returnUrl);
  old.searchParams.delete('theme');
  old.searchParams.delete('color');
  expect([...old.searchParams.keys()].sort()).toEqual(['key', 'lang', 'origin', 'paymentId']);
  await page.goto(old.toString());

  // The design system's own light theme.
  await expect(page.getByTestId('forward')).toHaveCSS('background-color', 'rgb(30, 64, 175)', {
    timeout: 20_000,
  });
  await page.waitForURL(`${success}?paymentId=${paymentId}`);
});

test('runs under its nonce policy with no script blocked', async ({ page }) => {
  const blocked: string[] = [];
  await page.exposeFunction('reportBlocked', (what: string) => blocked.push(what));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      const report = (window as unknown as { reportBlocked(what: string): void }).reportBlocked;
      if (location.pathname === '/return') report(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`);
    });
  });
  const complaints: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) complaints.push(m.text());
  });
  page.on('pageerror', (error) => complaints.push(error.message));
  const success = `${ALLOWED_HOST}/thanks`;
  const { attemptKey, returnUrl, paymentId } = await leaveForGateway(
    page,
    SEED.plans.basic,
    `/?successUrl=${encodeURIComponent(success)}`,
  );
  complaints.length = 0;

  // The page asks the API, shows that it waits, then the outcome, then moves on: all by script.
  const response = page.waitForResponse((r) => r.url().startsWith(`${CHECKOUT_URL}/return?`));
  await comeBack(page, returnUrl, { vnp_ResponseCode: '00' });
  expect((await response).headers()['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^' ]+';/);
  await expect(page.getByRole('heading', { name: 'Thanh toán đang được xử lý' })).toBeVisible();
  expect(page.url()).toContain('vnp_ResponseCode=00');
  await gatewayCallback(attemptKey, 'SUCCEEDED', '99000');
  await page.waitForURL(`${success}?paymentId=${paymentId}`, { timeout: 20_000 });

  expect(blocked).toEqual([]);
  expect(complaints).toEqual([]);
});

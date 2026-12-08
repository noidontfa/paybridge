import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { API_URL, CHECKOUT_URL, DISALLOWED_HOST, SEED } from './env.js';

// The Customer's experience, on a plain HTML host page embedding the snippet,
// against the real API with its seed data: the "Home page pricing" table
// (Vietnamese, light, #4f46e5, "Mua ngay") with Basic, Pro (recommended) and
// the archived Legacy Starter. Basic allows every enabled gateway, among them
// the fake QR gateway.

interface Outcome {
  via: 'callback' | 'event';
  outcome: 'success' | 'cancel' | 'error';
  detail: { paymentId: string | null; reason?: string };
}

const card = (page: Page, planId: string) => page.locator(`[data-plan-id="${planId}"]`);
const checkoutFrame = (page: Page) => page.frameLocator('[data-paybridge-modal] iframe');
const closeModal = (page: Page) => page.locator('[data-paybridge-modal] .pb-close').click();
const outcomes = (page: Page) =>
  page.evaluate(() => (window as unknown as { __outcomes: Outcome[] }).__outcomes);

async function buyBasicByQr(page: Page): Promise<string> {
  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
  const frame = checkoutFrame(page);
  await expect(frame.getByTestId('plan-name')).toHaveText('Basic');
  await frame.getByRole('button', { name: 'Fake QR' }).click();
  const qr = frame.locator('[data-qr-payload]');
  await expect(qr.locator('svg')).toBeVisible();
  return (await qr.getAttribute('data-qr-payload'))!;
}

/** Pays a fake-qr attempt as the gateway would: a signed callback. */
async function payByQr(payload: string, amount: string): Promise<void> {
  const attemptKey = payload.replace('fake-qr://pay/', '');
  const body = JSON.stringify({ attemptKey, status: 'SUCCEEDED', amount });
  const signature = createHmac('sha256', SEED.fakeSecret).update(body).digest('hex');
  const res = await fetch(`${API_URL}/api/webhooks/fake-qr/${SEED.connections.fakeQr}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-fake-signature': signature },
    body,
  });
  expect(res.ok).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('draws the Pricing Table as cards with its theme, untouched by host styles', async ({ page }) => {
  const basic = card(page, SEED.plans.basic);
  const pro = card(page, SEED.plans.pro);
  await expect(basic.getByRole('heading', { name: 'Basic' })).toBeVisible();
  await expect(basic).toContainText('99.000');
  await expect(basic.getByRole('img', { name: 'Có', exact: true })).toHaveCount(2);
  await expect(basic.getByRole('img', { name: 'Không có', exact: true })).toHaveCount(1);
  await expect(basic).toContainText('Priority support');
  await expect(pro).toContainText('Khuyên dùng');
  await expect(basic).not.toContainText('Khuyên dùng');

  const button = basic.getByRole('button', { name: 'Mua ngay' });
  await expect(button).toHaveCSS('background-color', 'rgb(79, 70, 229)');
  await expect(basic.getByRole('heading', { name: 'Basic' })).not.toHaveCSS('color', 'rgb(255, 0, 0)');
  await expect(button).not.toHaveCSS('font-size', '40px');
});

test('shows an archived Pricing Plan as unavailable, with the reason only in the console', async ({ page }) => {
  const messages: string[] = [];
  page.on('console', (m) => messages.push(m.text()));
  await page.reload();

  const legacy = card(page, SEED.plans.legacy);
  await expect(legacy).toContainText('Hiện chưa thể thanh toán');
  await expect(legacy.getByRole('button', { name: 'Mua ngay' })).toBeDisabled();
  await expect(legacy).not.toContainText('ARCHIVED');
  expect(messages.some((m) => m.includes('PRICING_PLAN_ARCHIVED'))).toBe(true);
});

test('buys a Pricing Plan by QR with the fake gateway and calls onSuccess', async ({ page }) => {
  const payload = await buyBasicByQr(page);
  const frame = checkoutFrame(page);
  await expect(frame.getByTestId('amount')).toContainText('99.000');

  await payByQr(payload, '99000');

  await expect(frame.getByText('Thanh toán thành công')).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => outcomes(page)).toHaveLength(2);
  const [first, second] = await outcomes(page);
  expect(new Set([first!.via, second!.via])).toEqual(new Set(['callback', 'event']));
  expect(first!.outcome).toBe('success');
  expect(second!.outcome).toBe('success');
  expect(first!.detail.paymentId).toMatch(/^[0-9a-f-]{36}$/);
  expect(second!.detail.paymentId).toBe(first!.detail.paymentId);

  // Closing after success is not a cancel.
  await frame.getByRole('button', { name: 'Xong' }).click();
  await expect(page.locator('[data-paybridge-modal]')).toHaveCount(0);
  expect(await outcomes(page)).toHaveLength(2);
});

test('closes the checkout window on Escape, which cancels', async ({ page }) => {
  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
  await expect(checkoutFrame(page).getByTestId('plan-name')).toHaveText('Basic');
  await expect(page.locator('[data-paybridge-modal] .pb-close')).toBeFocused();

  await page.keyboard.press('Escape');

  await expect(page.locator('[data-paybridge-modal]')).toHaveCount(0);
  expect((await outcomes(page)).map((o) => o.outcome)).toEqual(['cancel', 'cancel']);
});

// Keys pressed inside the iframe never reach the host page: the checkout page asks to be closed.
for (const [name, path] of [
  ['the current script', '/'],
  ['the 1.0.0 script', '/?sdk=1.0.0'],
] as const) {
  test(`closes the checkout window on Escape pressed inside it, with ${name}`, async ({ page }) => {
    await page.goto(path);
    await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
    const gateway = checkoutFrame(page).getByRole('button', { name: 'Fake QR' });
    await gateway.focus();
    await expect(gateway).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(page.locator('[data-paybridge-modal]')).toHaveCount(0);
    expect((await outcomes(page)).map((o) => o.outcome)).toEqual(['cancel', 'cancel']);
  });
}

test.describe('on a host page with an unusual base font size', () => {
  /** The sizes of the cards and of the checkout window, as the Customer gets them. */
  async function sizes(page: Page, rootFontSize: string) {
    await page.goto(`/?rootFontSize=${rootFontSize}`);
    await expect(page.locator('html')).toHaveCSS('font-size', rootFontSize);
    const basic = card(page, SEED.plans.basic);
    const buy = basic.getByRole('button', { name: 'Mua ngay' });
    const size = async (target: Locator) => {
      const box = (await target.boundingBox())!;
      return {
        width: box.width,
        height: box.height,
        fontSize: await target.evaluate((element) => getComputedStyle(element).fontSize),
      };
    };
    const drawn = {
      card: await size(basic),
      name: await size(basic.getByRole('heading', { name: 'Basic' })),
      price: await size(basic.getByText('99.000')),
      buy: await size(buy),
    };
    await buy.click();
    const window = page.locator('[data-paybridge-modal]');
    return {
      ...drawn,
      dialog: await size(window.getByRole('dialog')),
      close: await size(window.getByRole('button', { name: 'Đóng' })),
    };
  }

  test('keeps the size of the cards and the checkout window', async ({ page }) => {
    const usual = await sizes(page, '16px');
    expect(usual.name.fontSize).toBe('18px');
    expect(usual.price.fontSize).toBe('28px');
    expect(usual.buy.height).toBe(44);
    expect(usual.dialog).toMatchObject({ width: 480, height: 640 });
    expect(usual.close).toMatchObject({ width: 44, height: 44 });

    expect(await sizes(page, '40px')).toEqual(usual);
    expect(await sizes(page, '8px')).toEqual(usual);
  });
});

test("opens the checkout window in the Pricing Table's theme", async ({ page }) => {
  // The seed's table is light: the same one, answered as dark.
  await page.route('**/api/checkout/pricing-tables/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), theme: 'dark' } });
  });
  await page.reload();

  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();

  const window = page.locator('[data-paybridge-modal]');
  await expect(window.getByRole('dialog')).toHaveCSS('background-color', 'rgb(11, 17, 32)');
  await expect(window.getByRole('button', { name: 'Đóng' })).toHaveCSS('color', 'rgb(248, 250, 252)');
});

test('still sells to a host page pinned to 1.0.0, which is served the script as released', async ({ page, request }) => {
  const released = readFileSync(new URL('../frozen/paybridge-1.0.0.js', import.meta.url), 'utf8');
  const served = await request.get(`${CHECKOUT_URL}/v1.0.0/paybridge.js`);
  const config = { checkoutUrl: CHECKOUT_URL, apiUrl: API_URL, version: '1.0.0' };
  expect(await served.text()).toBe(
    `(function (__PAYBRIDGE_CONFIG__) {\n${released}\n})(${JSON.stringify(config)});\n`,
  );

  await page.goto('/?sdk=1.0.0');
  const payload = await buyBasicByQr(page);
  expect(await page.evaluate(() => (window as unknown as { PayBridge: object }).PayBridge)).toEqual({ version: '1.0.0' });
  await payByQr(payload, '99000');

  const frame = checkoutFrame(page);
  await expect(frame.getByText('Thanh toán thành công')).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await outcomes(page)).map((o) => o.outcome)).toEqual(['success', 'success']);
  await frame.getByRole('button', { name: 'Xong' }).click();
  await expect(page.locator('[data-paybridge-modal]')).toHaveCount(0);
});

test('calls onCancel with the Payment when the Customer closes the checkout', async ({ page }) => {
  await buyBasicByQr(page);

  await closeModal(page);

  await expect(page.locator('[data-paybridge-modal]')).toHaveCount(0);
  const cancels = (await outcomes(page)).filter((o) => o.outcome === 'cancel');
  expect(cancels.map((o) => o.via).sort()).toEqual(['callback', 'event']);
  expect(cancels[0]!.detail.paymentId).toMatch(/^[0-9a-f-]{36}$/);
});

test('resumes the same open Payment when the checkout is reopened', async ({ page }) => {
  const payload = await buyBasicByQr(page);
  await closeModal(page);

  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();

  const qr = checkoutFrame(page).locator('[data-qr-payload]');
  await expect(qr).toHaveAttribute('data-qr-payload', payload);
  await closeModal(page);
  const paymentIds = (await outcomes(page))
    .filter((o) => o.via === 'callback')
    .map((o) => o.detail.paymentId);
  expect(paymentIds).toHaveLength(2);
  expect(paymentIds[1]).toBe(paymentIds[0]);
});

test('lets the Customer switch PaymentGateway after abandoning an attempt', async ({ page }) => {
  await page.route('https://fake-gateway.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Fake gateway</title>' }),
  );
  const first = await buyBasicByQr(page);
  let frame = checkoutFrame(page);

  // Off to the redirect gateway's page, then straight back with the browser.
  await frame.getByTestId('switch-gateway').click();
  await frame.getByRole('button', { name: 'Fake gateway' }).click();
  await page.waitForURL(/^https:\/\/fake-gateway\.test\//);
  await page.goBack();
  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
  frame = checkoutFrame(page);

  // The resumed redirect attempt waits for the Customer instead of leaving again.
  await expect(frame.getByRole('link', { name: 'Tiếp tục đến trang thanh toán' })).toBeVisible();
  await frame.getByTestId('switch-gateway').click();
  await frame.getByRole('button', { name: 'Fake QR' }).click();

  const qr = frame.locator('[data-qr-payload]');
  await expect(qr.locator('svg')).toBeVisible();
  const second = await qr.getAttribute('data-qr-payload');
  expect(second).not.toBe(first);
  await payByQr(second!, '99000');
  await expect(frame.getByText('Thanh toán thành công')).toBeVisible({ timeout: 20_000 });
});

test('asks for an email first when the snippet says so, and sends it with the Customer Reference', async ({ page }) => {
  await page.goto('/?askEmail=true&customerRef=user-77');
  const starts: unknown[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/checkout/payments') {
      starts.push(r.postDataJSON());
    }
  });
  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
  const frame = checkoutFrame(page);
  await expect(frame.getByTestId('plan-name')).toHaveText('Basic');
  const email = frame.getByLabel('Email của bạn');

  await email.fill('not-an-email');
  await frame.getByRole('button', { name: 'Tiếp tục' }).click();
  // `#app`: beside the page's content, Next.js keeps an empty announcer that is an alert too.
  await expect(frame.locator('#app').getByRole('alert')).toHaveText('Vui lòng nhập một email hợp lệ');
  expect(starts).toHaveLength(0);

  await email.fill('  An@Example.com ');
  await frame.getByRole('button', { name: 'Tiếp tục' }).click();
  await frame.getByRole('button', { name: 'Fake QR' }).click();
  const payload = await frame.locator('[data-qr-payload]').getAttribute('data-qr-payload');
  expect(starts).toEqual([
    expect.objectContaining({ customerReference: 'user-77', customerEmail: 'an@example.com' }),
  ]);

  await payByQr(payload!, '99000');
  await expect(frame.getByText('Thanh toán thành công')).toBeVisible({ timeout: 20_000 });
});

test('starts the Payment at once when the snippet does not ask for an email', async ({ page }) => {
  await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
  const frame = checkoutFrame(page);

  await expect(frame.getByRole('button', { name: 'Fake QR' })).toBeVisible();
  await expect(frame.getByLabel('Email của bạn')).toHaveCount(0);
});

for (const [name, query, reason] of [
  ['a deleted Pricing Table', `table=${randomUUID()}`, 'PRICING_TABLE_NOT_FOUND'],
  ['an unknown or revoked key', 'key=pb_pk_revoked_00000000000000000000000000', 'INVALID_PUBLISHABLE_KEY'],
] as const) {
  test(`shows "not available" for ${name}, with the reason only in the console`, async ({ page }) => {
    const messages: string[] = [];
    page.on('console', (m) => messages.push(m.text()));

    await page.goto(`/?lang=vi&${query}`);

    await expect(page.locator('[data-paybridge-pricing-table]')).toContainText(
      'Hiện chưa thể thanh toán',
    );
    await expect(page.locator('[data-paybridge-pricing-table]')).not.toContainText(reason);
    await expect.poll(() => messages.some((m) => m.includes(reason))).toBe(true);
    await expect.poll(async () => (await outcomes(page)).map((o) => o.detail.reason)).toEqual([
      reason,
      reason,
    ]);
  });
}

test('refuses a host page on an origin the key does not allow', async ({ page }) => {
  const messages: string[] = [];
  page.on('console', (m) => messages.push(m.text()));

  await page.goto(`${DISALLOWED_HOST}/`);

  await expect(page.locator('[data-paybridge-pricing-table]')).toContainText(
    'Payment is not available right now',
  );
  await expect(page.locator('[data-plan-id]')).toHaveCount(0);
  await expect.poll(() => messages.some((m) => m.includes('ORIGIN_NOT_ALLOWED'))).toBe(true);
});

test.describe('the checkout page in a frame', () => {
  const frameLoaded = (page: Page) =>
    page.frameLocator('#checkout').locator('#app').count();

  test('loads on an allowed origin', async ({ page }) => {
    await page.goto('/raw-iframe');

    await expect.poll(() => frameLoaded(page)).toBe(1);
  });

  for (const [name, hostOrigin] of [
    ['naming itself', undefined],
    ['claiming to be an allowed origin', 'http://localhost:5173'],
  ] as const) {
    test(`refuses to load on a disallowed origin ${name}`, async ({ page }) => {
      const query = hostOrigin ? `?hostOrigin=${encodeURIComponent(hostOrigin)}` : '';
      const checkoutResponse = page.waitForResponse((r) => r.url().includes('/checkout?'));

      await page.goto(`${DISALLOWED_HOST}/raw-iframe${query}`);
      await checkoutResponse;

      await expect
        .poll(() => page.frames().some((f) => f.url().startsWith('chrome-error://')))
        .toBe(true);
      expect(await frameLoaded(page)).toBe(0);
    });
  }
});

test.describe('the checkout page in the window', () => {
  const ATTEMPTS = '**/api/checkout/payments/*/attempts';

  async function openBasic(page: Page, path = '/') {
    await page.goto(path);
    await card(page, SEED.plans.basic).getByRole('button', { name: 'Mua ngay' }).click();
    const frame = checkoutFrame(page);
    await expect(frame.getByTestId('plan-name')).toHaveText('Basic');
    return frame;
  }

  /** What the checkout page's scripts and its browser complain of under its policy. */
  async function watchPolicy(page: Page): Promise<string[]> {
    const complaints: string[] = [];
    await page.exposeFunction('reportBlocked', (what: string) => complaints.push(what));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        const report = (window as unknown as { reportBlocked(what: string): void }).reportBlocked;
        if (location.pathname === '/checkout') report(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`);
      });
    });
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) complaints.push(m.text());
    });
    page.on('pageerror', (error) => complaints.push(error.message));
    return complaints;
  }

  test("is drawn in the Pricing Table's language and main colour, in Lexend", async ({ page }) => {
    const frame = await openBasic(page, '/?askEmail=true');
    const next = frame.getByRole('button', { name: 'Tiếp tục' });

    await expect(next).toHaveCSS('background-color', 'rgb(79, 70, 229)');
    await expect(next).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(frame.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(frame.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(frame.getByRole('heading', { name: 'Basic' })).toHaveCSS('font-family', /Lexend/);
    const fontLoaded = await frame.locator('body').evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((f) => f.family.includes('Lexend') && f.status === 'loaded');
    });
    expect(fontLoaded).toBe(true);
  });

  test('takes a dark theme', async ({ page }) => {
    // The seed's Pricing Table is light: the same table, as a dark one answers.
    await page.route('**/api/checkout/pricing-tables/*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), theme: 'dark' } });
    });

    const frame = await openBasic(page);

    await expect(frame.locator('body')).toHaveCSS('background-color', 'rgb(11, 17, 32)');
    await expect(frame.getByRole('heading', { name: 'Basic' })).toHaveCSS('color', 'rgb(248, 250, 252)');
  });

  test('fits a narrow screen, with controls large enough to tap and a visible focus', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const frame = await openBasic(page, '/?askEmail=true');
    const email = frame.getByLabel('Email của bạn');
    const next = frame.getByRole('button', { name: 'Tiếp tục' });

    await expect(email).toBeFocused();
    await expect(email).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await expect(next).toHaveCSS('outline-style', 'solid');
    await expect(next).toHaveCSS('outline-width', '3px');
    for (const control of [email, next]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const overflow = () =>
      frame.locator('html').evaluate((html) => html.scrollWidth - html.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);

    await email.fill('an@example.com');
    await next.click();
    const qr = frame.getByRole('button', { name: 'Fake QR' });
    expect((await qr.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await qr.click();
    await expect(frame.locator('[data-qr-payload] svg')).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
  });

  test('announces a refused attempt and lets the Customer choose again', async ({ page }) => {
    await page.route(ATTEMPTS, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, status: 500, json: {} });
    });
    const frame = await openBasic(page);
    await expect(frame.locator('#app')).toHaveAttribute('aria-live', 'polite');

    await frame.getByRole('button', { name: 'Fake QR' }).click();

    await expect(frame.locator('#app').getByRole('alert')).toHaveText('Đã có lỗi xảy ra. Vui lòng thử lại.');
    await expect(frame.getByRole('button', { name: 'Fake QR' })).toBeEnabled();
  });

  test('resumes a Payment with the session token kept where it always was', async ({ page }) => {
    const token = 'kept'.repeat(8);
    await page.addInitScript(
      ({ origin, token }) => {
        if (location.origin === origin) localStorage.setItem('paybridge.checkout-session-token', token);
      },
      { origin: CHECKOUT_URL, token },
    );
    const started = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/checkout/payments',
    );

    await openBasic(page);

    expect((await started).postDataJSON()).toMatchObject({ sessionToken: token });
  });

  test('runs under its nonce policy with no script blocked', async ({ page }) => {
    const complaints = await watchPolicy(page);
    const response = page.waitForResponse((r) => r.url().startsWith(`${CHECKOUT_URL}/checkout?`));

    const payload = await buyBasicByQr(page);

    expect((await response).headers()['content-security-policy']).toMatch(
      /script-src 'self' https:\/\/js\.stripe\.com 'nonce-[^' ]+';/,
    );
    await payByQr(payload, '99000');
    await expect(checkoutFrame(page).getByText('Thanh toán thành công')).toBeVisible({ timeout: 20_000 });
    expect(complaints).toEqual([]);
  });

  test("loads Stripe.js under that policy and gives its form the Pricing Table's look", async ({ page }) => {
    const complaints = await watchPolicy(page);
    // No Stripe connection is seeded: the attempt is answered as Stripe's would
    // be, and Stripe.js is a stand-in that writes down what it is given.
    await page.route(ATTEMPTS, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const nextAction = {
        type: 'CLIENT_SDK',
        token: 'pi_1_secret_2',
        clientParams: { publishableKey: 'pk_test_stand_in' },
      };
      body.attempt.nextAction = body.payment.attempt.nextAction = nextAction;
      await route.fulfill({ response, json: body });
    });
    await page.route('https://js.stripe.com/v3/', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `window.Stripe = () => ({
          elements: ({ appearance }) => ({ create: () => {
            let ready;
            return {
              on: (event, handler) => { ready = handler; },
              mount: (element) => { element.textContent = JSON.stringify(appearance); ready(); },
            };
          } }),
          confirmPayment: async () => ({}),
        });`,
      }),
    );
    const frame = await openBasic(page);

    await frame.getByRole('button', { name: 'Fake QR' }).click();

    await expect(frame.locator('[data-stripe-element]')).toHaveText(
      JSON.stringify({ theme: 'stripe', variables: { colorPrimary: '#4f46e5' } }),
    );
    const pay = frame.getByRole('button', { name: 'Thanh toán', exact: true });
    await expect(pay).toBeEnabled();
    await page.mouse.move(0, 0); // else the button, drawn under the pointer, shows its hover colour
    await expect(pay).toHaveCSS('background-color', 'rgb(79, 70, 229)');
    expect(complaints).toEqual([]);
  });
});

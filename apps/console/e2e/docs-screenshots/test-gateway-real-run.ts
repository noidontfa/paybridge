/**
 * Takes the Quickstart's Test Gateway screenshots from a REAL run, by hand:
 *
 *   pnpm docker:up && pnpm db:seed && pnpm dev     # API :9999, checkout :3200, sample shop :5175, Console :8888 (real mode, signs in as the seed's admin)
 *   pnpm --filter @paybridge/console docs:screenshots:test-gateway
 *
 * The Test Gateway page is served by the checkout app, not the Console, so the
 * mock-mode pipeline (`pnpm docs:screenshots`) cannot photograph it. This script
 * walks the sample shop like a Customer (the same steps as
 * apps/sample-shop/e2e/shop.spec.ts) and saves four images (the fourth is the real Console's Gateway Connections screen) into public/docs/.
 * Only seed and sample data appear. Not run in CI and not part of `shots.ts`.
 * `pnpm docs:screenshots:all` runs this after the mock-mode pipeline, once the stack is checked.
 */
import path from 'node:path';
import { chromium } from '@playwright/test';

const SHOP_URL = process.env.SAMPLE_SHOP_URL ?? 'http://localhost:5175';
const CONSOLE_URL = process.env.CONSOLE_URL ?? 'http://localhost:8888';
const OUT_DIR = path.join(import.meta.dirname, '..', '..', 'public', 'docs');
const VIEWPORT = { width: 1280, height: 800 };

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  const context = await browser.newContext({ viewport: VIEWPORT, colorScheme: 'light', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), animations: 'disabled' });

  await page.goto(SHOP_URL);
  await page.getByText('Signed in as demo-user-1').waitFor();
  await page.getByRole('button', { name: /Mua ngay|Buy now/ }).first().click();
  const frame = page.frameLocator('[data-paybridge-modal] iframe');
  const gateway = frame.getByRole('button', { name: 'Test Gateway' });
  await gateway.waitFor();
  await shot('quickstart-checkout-frame');

  await gateway.click();
  await page.waitForURL(/\/test-gateway\/[0-9a-f-]{36}$/);
  await page.getByTestId('outcome-PAID').waitFor();
  await shot('test-gateway-page');

  await page.getByTestId('outcome-PAID').click();
  await page.waitForURL(/\/result\?paymentId=/, { timeout: 30_000 });
  await page.getByText('SUCCEEDED').first().waitFor({ timeout: 30_000 });
  await page.getByTestId('webhook-verified').first().waitFor({ timeout: 30_000 });
  await page.getByTestId('unlock').waitFor({ timeout: 30_000 });
  await shot('sample-shop-result');
  await context.close();

  // The Gateway Connections screen in Test Mode, from the real Console with the
  // seed's Organization Admin: mock mode has no Test Gateway, the real seed does.
  const consoleContext = await browser.newContext({ viewport: VIEWPORT, colorScheme: 'light', reducedMotion: 'reduce' });
  await consoleContext.addCookies([{ name: 'pb_mode', value: 'test', url: CONSOLE_URL }]);
  await consoleContext.addInitScript(() => localStorage.setItem('theme', 'light'));
  const consolePage = await consoleContext.newPage();
  await consolePage.goto(`${CONSOLE_URL}/sign-in`);
  await consolePage.getByLabel('Email').fill('admin@default.paybridge.dev');
  await consolePage.getByLabel('Password').fill('paybridge-dev-password');
  await consolePage.getByRole('button', { name: 'Sign in' }).click();
  await consolePage.waitForURL((url) => !url.pathname.startsWith('/sign-in'));
  await consolePage.goto(`${CONSOLE_URL}/settings/gateway-connections`);
  await consolePage.getByRole('heading', { name: 'Gateway Connections' }).waitFor();
  await consolePage.getByRole('status', { name: 'Loading Gateway Connections' }).waitFor({ state: 'hidden' });
  await consolePage.screenshot({ path: path.join(OUT_DIR, 'quickstart-gateway-connections.png'),
    animations: 'disabled',
    // Without the sidebar: the real run is signed in as the seed's admin, whose name sits there.
    clip: { x: 256, y: 0, width: VIEWPORT.width - 256, height: VIEWPORT.height },
  });
  await consoleContext.close();
} finally {
  await browser.close();
}

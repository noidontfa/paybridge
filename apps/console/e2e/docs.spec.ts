import { expect, test } from '@playwright/test';

// Mock mode has no sign-in: the Operator role is simulated with this cookie
// (`src/server/session-user.ts`). Without it the mock identity may do everything.
const OPERATOR_COOKIE = { name: 'pb_mock_role', value: 'OPERATOR' };

test.describe('Docs as an Admin', () => {
  test('opens the overview from the sidebar with the flow diagram and a table of contents', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-sidebar="sidebar"]').getByRole('link', { name: 'Docs' }).click();
    await expect(page).toHaveURL(/\/docs$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
    await expect(page.getByRole('img', { name: /payment flow/i })).toBeVisible();
    const toc = page.getByRole('navigation', { name: 'Docs contents' });
    await expect(toc.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
  });

  test('every image on the overview loads', async ({ page }) => {
    await page.goto('/docs');
    const images = page.locator('article img');
    await expect(images.first()).toBeVisible();
    const broken = await images.evaluateAll((imgs) =>
      (imgs as HTMLImageElement[]).filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
    );
    expect(broken).toEqual([]);
  });

  test('an unknown docs route is not found', async ({ page }) => {
    const response = await page.goto('/docs/nope');
    expect(response?.status()).toBe(404);
  });
});

test.describe('Docs reference: Checkout and Settings', () => {
  const pages = [
    { path: '/docs/reference/checkout', title: 'Checkout', sections: ['Pricing Plans', 'Pricing Tables'] },
    {
      path: '/docs/reference/settings',
      title: 'Settings',
      sections: ['Users', 'Invitations', 'API Keys', 'Publishable Keys', 'Gateway Connections', 'Webhook Endpoints'],
    },
  ];
  for (const { path, title, sections } of pages) {
    test(`${title} reference renders with its table of contents, sections and loaded images`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
      const toc = page.getByRole('navigation', { name: 'Docs contents' });
      await expect(toc.getByRole('link', { name: title, exact: true })).toHaveAttribute('aria-current', 'page');
      for (const section of sections) {
        await expect(page.locator('article').getByRole('heading', { level: 2, name: section })).toBeVisible();
      }
      const images = page.locator('article img');
      await expect(images).toHaveCount(sections.length);
      await expect(images.first()).toBeVisible();
      const broken = await images.evaluateAll((imgs) =>
        (imgs as HTMLImageElement[]).filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
      );
      expect(broken).toEqual([]);
    });
  }

  test('an Operator gets nothing at the reference routes', async ({ context, baseURL, page }) => {
    await context.addCookies([{ ...OPERATOR_COOKIE, url: baseURL! }]);
    const response = await page.goto('/docs/reference/settings');
    expect(response?.status()).toBe(404);
  });
});

test.describe('Docs as an Operator', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ ...OPERATOR_COOKIE, url: baseURL! }]);
  });

  test('has no Docs item in the sidebar and gets nothing at the docs routes', async ({ page }) => {
    await page.goto('/');
    const sidebar = page.locator('[data-sidebar="sidebar"]');
    await expect(sidebar.getByRole('link', { name: 'Payments', exact: true })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Docs' })).toHaveCount(0);
    const response = await page.goto('/docs');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('img', { name: /payment flow/i })).toHaveCount(0);
  });
});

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

  test('the API-integration guide renders with a table of contents and a Swagger link', async ({ page }) => {
    await page.goto('/docs');
    const toc = page.getByRole('navigation', { name: 'Docs contents' });
    await toc.getByRole('link', { name: 'API integration' }).click();
    await expect(page).toHaveURL(/\/docs\/api-integration$/);
    await expect(page.getByRole('heading', { level: 1, name: 'API integration' })).toBeVisible();
    await expect(toc.getByRole('link', { name: 'API integration' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 2, name: 'Verify a Webhook' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'API reference (Swagger)' })).toHaveAttribute('href', 'http://api.test:9999/docs');
    await expect(page.locator('pre[aria-label="Create a Payment (curl)"]')).toContainText('"upstreamReference"');
  });

  test('the AI agents guide shows how to set up the MCP server and connect an agent', async ({ page }) => {
    await page.goto('/docs');
    const toc = page.getByRole('navigation', { name: 'Docs contents' });
    await toc.getByRole('link', { name: 'AI agents (MCP)' }).click();
    await expect(page).toHaveURL(/\/docs\/ai-agents$/);
    await expect(page.getByRole('heading', { level: 1, name: 'AI agents (MCP)' })).toBeVisible();
    for (const name of ['Connect an agent', 'Run the MCP server', 'What the agent can do', 'If it does not work']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    await expect(page.locator('pre[aria-label="MCP configuration"]')).toContainText('http://mcp.test:9997/mcp');
    await expect(page.locator('pre[aria-label="Claude Code command"]')).toContainText('--transport http');
    const images = page.locator('article img');
    await expect(images).toHaveCount(2);
    await expect
      .poll(() => images.evaluateAll((imgs) => (imgs as HTMLImageElement[]).filter((img) => !img.complete || img.naturalWidth === 0).length))
      .toBe(0);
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

test.describe('Roles, Platform, Refunds and Concepts', () => {
  for (const [slug, title] of [
    ['roles', 'Roles and Permissions'],
    ['platform', 'Platform'],
    ['refunds', 'Refunds'],
    ['concepts', 'Concepts'],
  ]) {
    test(`${title} renders with the table of contents`, async ({ page }) => {
      await page.goto(`/docs/${slug}`);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      const toc = page.getByRole('navigation', { name: 'Docs contents' });
      await expect(toc.getByRole('link', { name: title, exact: true })).toHaveAttribute('aria-current', 'page');
    });
  }

  test('Concepts defines Mode as the glossary does', async ({ page }) => {
    await page.goto('/docs/concepts');
    await expect(page.getByText('One of the two separate worlds inside an Organization', { exact: false })).toBeVisible();
  });
});

test.describe('Docs as an Organization Admin', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'pb_mock_role', value: 'ORGANIZATION_ADMIN', url: baseURL! }]);
  });

  test('opens Docs but has no Platform page in the contents and gets 404 at its route', async ({ page }) => {
    await page.goto('/docs');
    const toc = page.getByRole('navigation', { name: 'Docs contents' });
    await expect(toc.getByRole('link', { name: 'Roles and Permissions' })).toBeVisible();
    await expect(toc.getByRole('link', { name: 'Platform', exact: true })).toHaveCount(0);
    const response = await page.goto('/docs/platform');
    expect(response?.status()).toBe(404);
  });
});

test.describe('Go-live guide', () => {
  test('renders with a table of contents, and every image loads', async ({ page }) => {
    await page.goto('/docs/go-live');
    await expect(page.getByRole('heading', { level: 1, name: 'Go live' })).toBeVisible();
    const toc = page.getByRole('navigation', { name: 'Docs contents' });
    await expect(toc.getByRole('link', { name: 'Go live' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 2, name: /What does not carry over/ })).toBeVisible();
    const images = page.locator('article img');
    await expect(images.first()).toBeVisible();
    const broken = await images.evaluateAll((imgs) =>
      (imgs as HTMLImageElement[]).filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
    );
    expect(broken).toEqual([]);
  });
});

test.describe('Docs as an Operator', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ ...OPERATOR_COOKIE, url: baseURL! }]);
  });

  test('has the Docs item in the sidebar and reads the docs', async ({ page }) => {
    await page.goto('/');
    const sidebar = page.locator('[data-sidebar="sidebar"]');
    await expect(sidebar.getByRole('link', { name: 'Docs' })).toBeVisible();
    const response = await page.goto('/docs/reference/exceptions');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Exceptions', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Docs contents' }).getByRole('link', { name: 'Platform' })).toHaveCount(0);
  });

  test('gets no Platform page either', async ({ page }) => {
    const response = await page.goto('/docs/platform');
    expect(response?.status()).toBe(404);
  });
});

test.describe('Docs reference: Payments and Developers', () => {
  const pages = [
    ['payments', 'Payments'],
    ['exceptions', 'Exceptions'],
    ['gateways', 'Gateways'],
    ['callbacks', 'Callbacks'],
    ['webhook-deliveries', 'Webhook deliveries'],
    ['events', 'Events'],
    ['audit-log', 'Audit log'],
  ] as const;

  for (const [slug, title] of pages) {
    test(`${title} renders with a screenshot and the table of contents`, async ({ page }) => {
      await page.goto(`/docs/reference/${slug}`);
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
      const toc = page.getByRole('navigation', { name: 'Docs contents' });
      await expect(toc.getByRole('link', { name: title, exact: true })).toHaveAttribute('aria-current', 'page');
      const image = page.locator('article img').first();
      await expect(image).toBeVisible();
      expect(await image.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    });
  }

  test('Exceptions says it is Reviews, and Callbacks and Webhooks are told apart', async ({ page }) => {
    await page.goto('/docs/reference/exceptions');
    await expect(page.locator('article')).toContainText("Exceptions is the Console's name for Reviews");
    await page.goto('/docs/reference/callbacks');
    await expect(page.getByRole('complementary', { name: 'Note' })).toContainText('A Webhook is outbound');
  });
});

test.describe('Docs on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the contents are a dropdown that switches page', async ({ page }) => {
    await page.goto('/docs');
    await expect(page.getByRole('navigation', { name: 'Docs contents' })).toBeHidden();
    await page.getByRole('button', { name: 'Docs pages' }).click();
    await page.getByRole('menuitem', { name: 'Concepts' }).click();
    await expect(page).toHaveURL(/\/docs\/concepts$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Concepts' })).toBeVisible();
  });
});

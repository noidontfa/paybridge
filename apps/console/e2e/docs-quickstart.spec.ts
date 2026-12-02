import { expect, test } from '@playwright/test';

// The Quickstart page in mock mode: it renders with the table of contents, its
// images load, and its snippet is the one the Pricing Table screen generates.

test('the Quickstart opens from the table of contents with every step and image', async ({ page }) => {
  await page.goto('/docs');
  const toc = page.getByRole('navigation', { name: 'Docs contents' });
  await toc.getByRole('link', { name: 'Quickstart' }).click();
  await expect(page).toHaveURL(/\/docs\/quickstart$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Quickstart' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Docs contents' }).getByRole('link', { name: 'Quickstart' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { level: 3, name: /Test Gateway/ }).first()).toBeVisible();

  const images = page.locator('article img');
  await expect(images.first()).toBeVisible();
  expect(await images.count()).toBeGreaterThanOrEqual(8);
  const broken = await images.evaluateAll((imgs) =>
    (imgs as HTMLImageElement[]).filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
  );
  expect(broken).toEqual([]);
});

test('the Quickstart shows how to create an Agent key and connect an agent with it', async ({ page }) => {
  await page.goto('/docs/quickstart');
  const article = page.locator('article');
  await expect(article.getByRole('heading', { level: 2, name: 'Let an AI agent set it up' })).toBeVisible();
  await expect(article.getByRole('heading', { level: 3, name: 'Create an Agent key' })).toBeVisible();
  await expect(article.getByRole('heading', { level: 3, name: 'Connect your agent' })).toBeVisible();
  await expect(article.locator('pre[aria-label="Build the MCP server"]')).toContainText('pnpm --filter @paybridge/mcp-server build');
  const config = JSON.parse(await article.locator('pre[aria-label="MCP configuration"]').innerText());
  expect(config.mcpServers.paybridge).toEqual({
    command: 'node',
    args: ['/path/to/paybridge/apps/mcp-server/dist/main.js'],
    env: { PAYBRIDGE_API_URL: 'http://api.test:9999', PAYBRIDGE_AGENT_KEY: 'pb_test_YOUR_AGENT_KEY' },
  });
  await expect(article.locator('pre[aria-label="List Pricing Plans with the Agent key (curl)"]')).toContainText(
    'http://api.test:9999/api/agent/pricing-plans',
  );
  await expect(article.getByRole('heading', { level: 3, name: 'Let it check what is set up' })).toBeVisible();
  await expect(article.locator('pre[aria-label="Read the setup status with the Agent key (curl)"]')).toContainText(
    'http://api.test:9999/api/agent/setup-status',
  );
  await expect(article.getByRole('heading', { level: 3, name: 'Let it build the checkout' })).toBeVisible();
  await expect(article.locator('pre[aria-label="Get the Test snippet with the Agent key (curl)"]')).toContainText(
    'http://api.test:9999/api/agent/pricing-tables/$PRICING_TABLE_ID/snippet',
  );
  await expect(article.getByRole('heading', { level: 3, name: 'Let it check the test Payment' })).toBeVisible();
});

test('the snippet in the Quickstart is what the Pricing Table screen generates', async ({ page }) => {
  await page.goto('/docs/quickstart');
  const docsSnippet = (await page.getByLabel('snippet', { exact: true }).first().innerText()).trim();

  const suffix = Date.now().toString(36);
  const key = await page.request.post('/api/bff/internal/publishable-keys', {
    data: { label: `Quickstart ${suffix}`, allowedOrigins: ['http://localhost:5175'] },
  });
  const { id: keyId, key: publishableKey } = (await key.json()) as { id: string; key: string };
  const plan = await page.request.post('/api/bff/internal/pricing-plans', {
    data: {
      name: `Quickstart plan ${suffix}`,
      description: '',
      features: [],
      amount: '99000',
      allowedGatewayIds: [],
      successUrl: null,
      cancelUrl: null,
      expiryMinutes: 30,
    },
  });
  const { id: planId } = (await plan.json()) as { id: string };
  const table = await page.request.post('/api/bff/internal/pricing-tables', {
    data: {
      name: `Quickstart table ${suffix}`,
      planIds: [planId],
      recommendedPlanId: null,
      mainColor: '#4f46e5',
      theme: 'light',
      language: 'en',
      buttonText: 'Buy now',
    },
  });
  const { id: tableId } = (await table.json()) as { id: string };

  await page.goto(`/pricing-tables/${tableId}`);
  const embed = page.getByRole('region', { name: 'Embed' });
  await embed.getByRole('combobox', { name: 'Publishable Key' }).selectOption(keyId);
  const screenSnippet = (await embed.getByLabel('Snippet', { exact: true }).innerText()).trim();
  expect(screenSnippet).toContain(`data-key="${publishableKey}"`);

  const placeholders = (text: string) =>
    text.replace(/data-key="[^"]*"/, 'data-key="KEY"').replace(/data-table="[^"]*"/, 'data-table="TABLE"');
  expect(placeholders(docsSnippet)).toBe(placeholders(screenSnippet));
});

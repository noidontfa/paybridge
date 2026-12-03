import { expect, test } from '@playwright/test';

// Agent keys in mock mode (ADR 0013). It changes the mock store, so it runs in
// the `mutations` project, one test at a time.
test.describe.configure({ mode: 'serial' });

const LABEL = 'E2E coding agent';

const setMode = (context: import('@playwright/test').BrowserContext, mode: 'live' | 'test', baseURL: string | undefined) =>
  context.addCookies([{ name: 'pb_mode', value: mode, url: baseURL! }]);

test('is offered in Test Mode only', async ({ page, context, baseURL }) => {
  await setMode(context, 'live', baseURL);
  await page.goto('/settings/api-keys');

  await expect(page.getByText('Agent keys work in Test Mode only.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create Agent key' })).toHaveCount(0);
});

test('shows the fixed Permissions, then the key once, and lists its kind, creator and expiry', async ({ page, context, baseURL }) => {
  await setMode(context, 'test', baseURL);
  await page.goto('/settings/api-keys');
  await page.getByRole('button', { name: 'Create Agent key' }).click();
  const form = page.getByRole('form', { name: 'Create Agent key' });
  await expect(form.getByRole('list', { name: 'Agent key Permissions' })).toContainText('pricing:manage');
  await form.getByLabel('Agent key label').fill(LABEL);
  await form.getByRole('button', { name: 'Create Agent key' }).click();

  const banner = page.getByRole('status', { name: 'New API Key' });
  const full = await banner.getByRole('code').innerText();
  expect(full).toMatch(/^pb_test_/);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await banner.getByRole('button', { name: 'Copy API Key' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(full);

  await banner.getByRole('button', { name: 'Copy MCP configuration' }).click();
  const config = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(config.mcpServers.paybridge).toEqual({ url: 'http://mcp.test:9997/mcp', headers: { Authorization: `Bearer ${full}` } });

  const row = page.getByRole('row').filter({ hasText: LABEL });
  await expect(row).toContainText('Agent');
  await expect(row).toContainText('Mock Admin');
  await expect(row).toContainText('Active');
  const expires = await page.evaluate(() => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toLocaleDateString());
  await expect(row).toContainText(expires);

  // The full key is gone for good once the page is left.
  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: LABEL })).toBeVisible();
  await expect(page.getByText(full)).toHaveCount(0);
});

test('revokes the Agent key', async ({ page, context, baseURL }) => {
  await setMode(context, 'test', baseURL);
  await page.goto('/settings/api-keys');
  await page.getByRole('button', { name: `Revoke ${LABEL}` }).click();

  await expect(page.getByRole('row').filter({ hasText: LABEL })).toContainText('Revoked');
});

test('is not offered to an Operator', async ({ page, context, baseURL }) => {
  await setMode(context, 'test', baseURL);
  await context.addCookies([{ name: 'pb_mock_role', value: 'OPERATOR', url: baseURL! }]);
  await page.goto('/settings/api-keys');

  await expect(page.getByText('You do not have permission to manage API Keys.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create Agent key' })).toHaveCount(0);
});

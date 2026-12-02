import { expect, test } from '@playwright/test';

// What an agent changed with its Agent key shows under the key and its creator
// (ADR 0014). Agents act in Test Mode only; the mock's Test store holds one
// Pricing Plan an agent created. Read-only.
const PLAN = 'Agent starter';
const ACTOR = 'Agent Cursor dev (created by Dana Admin)';

test.beforeEach(({ context, baseURL }) => context.addCookies([{ name: 'pb_mode', value: 'test', url: baseURL! }]));

test('a Pricing Plan created by an agent shows the agent in the list and on the plan', async ({ page }) => {
  await page.goto('/pricing-plans');
  const row = page.getByRole('row').filter({ hasText: PLAN });
  await expect(row).toContainText(ACTOR);

  await row.getByRole('link', { name: PLAN }).click();
  await expect(page.getByText(`Last changed by ${ACTOR}`)).toBeVisible();
});

test('an Operator sees which agent changed a Pricing Plan', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'pb_mock_role', value: 'OPERATOR', url: baseURL! }]);
  await page.goto('/pricing-plans');

  await expect(page.getByRole('row').filter({ hasText: PLAN })).toContainText(ACTOR);
});

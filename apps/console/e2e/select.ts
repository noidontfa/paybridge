/** Drives the shadcn Select the way an Operator does: open the list, then click an option. */
import { expect, type Locator } from '@playwright/test';

export async function chooseOption(trigger: Locator, name: string) {
  // The list is portaled to the body, so options are looked up on the page.
  const list = trigger.page().getByRole('listbox');
  await trigger.click();
  await list.getByRole('option', { name, exact: true }).click();
  await expect(list).toBeHidden();
}

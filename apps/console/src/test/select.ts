/** Drives the shadcn Select the way an Operator does: open the list, then click an option. */
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect } from 'vitest';

async function open(user: UserEvent, trigger: HTMLElement) {
  await user.click(trigger);
  return screen.findByRole('listbox');
}

async function closed() {
  await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
}

export async function chooseOption(user: UserEvent, trigger: HTMLElement, name: string) {
  const list = await open(user, trigger);
  await user.click(within(list).getByRole('option', { name }));
  await closed();
}

/** The text of every option, in order. Closes the list again. */
export async function optionNames(user: UserEvent, trigger: HTMLElement) {
  const list = await open(user, trigger);
  const names = within(list)
    .getAllByRole('option')
    .map((option) => option.textContent);
  await user.keyboard('{Escape}');
  await closed();
  return names;
}

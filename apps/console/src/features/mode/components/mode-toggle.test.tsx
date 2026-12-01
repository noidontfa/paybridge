import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModeProvider } from './mode-provider';
import { ModeToggle } from './mode-toggle';
import { TestDataBanner } from './test-data-banner';
import type { Mode } from '../utils/mode';

function renderIn(mode: Mode) {
  return render(
    <ModeProvider mode={mode}>
      <TestDataBanner />
      <ModeToggle />
    </ModeProvider>,
  );
}

describe('the Mode toggle', () => {
  const reload = vi.fn();
  afterEach(() => {
    document.cookie = 'pb_mode=; path=/; max-age=0';
    vi.unstubAllGlobals();
    reload.mockReset();
  });

  it('shows which Mode the Console is in', () => {
    renderIn('live');
    expect(screen.getByRole('switch', { name: 'Test mode' })).not.toBeChecked();
    renderIn('test');
    expect(screen.getAllByRole('switch', { name: 'Test mode' })[1]).toBeChecked();
  });

  it('remembers the new Mode in the cookie the BFF forwards, then reloads', async () => {
    vi.stubGlobal('location', { reload });
    renderIn('live');
    await userEvent.click(screen.getByRole('switch', { name: 'Test mode' }));
    expect(document.cookie).toContain('pb_mode=test');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('switches back to Live', async () => {
    vi.stubGlobal('location', { reload });
    renderIn('test');
    await userEvent.click(screen.getByRole('switch', { name: 'Test mode' }));
    expect(document.cookie).toContain('pb_mode=live');
  });
});

describe('the Test data banner', () => {
  it('shows in Test Mode', () => {
    renderIn('test');
    expect(screen.getByRole('status')).toHaveTextContent('Test data');
  });

  it('is absent in Live Mode', () => {
    renderIn('live');
    expect(screen.queryByText(/Test data/)).toBeNull();
  });
});

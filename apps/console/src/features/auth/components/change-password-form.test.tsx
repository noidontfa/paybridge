import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChangePasswordForm } from './password-forms';

afterEach(() => vi.unstubAllGlobals());

describe('ChangePasswordForm', () => {
  it('clears the fields and can be used again after a successful change', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    render(<ChangePasswordForm />);
    const current = screen.getByLabelText('Current password');
    const next = screen.getByLabelText('New password');
    const repeated = screen.getByLabelText('Repeat the new password');
    fireEvent.change(current, { target: { value: 'old-password-123' } });
    fireEvent.change(next, { target: { value: 'new-password-123' } });
    fireEvent.change(repeated, { target: { value: 'new-password-123' } });

    fireEvent.submit(screen.getByRole('form', { name: 'Change password' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Password changed');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change password' })).toBeEnabled());
    for (const input of [current, next, repeated]) expect(input).toHaveValue('');
  });
});

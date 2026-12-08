import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AcceptInvitationForm, ChangePasswordForm, ForgotPasswordForm, ResetPasswordForm } from './password-forms';

describe('password forms', () => {
  // Submitted before the page has loaded its script, a form without a method sends its fields in the address.
  it.each([
    ['Forgot password', <ForgotPasswordForm key="forgot" />],
    ['Reset password', <ResetPasswordForm key="reset" token="token" />],
    ['Accept invitation', <AcceptInvitationForm key="invitation" token="token" />],
    ['Change password', <ChangePasswordForm key="change" />],
  ])('%s never puts what was typed in the address', (name, form) => {
    render(form);
    expect(screen.getByRole('form', { name })).toHaveAttribute('method', 'post');
  });
});

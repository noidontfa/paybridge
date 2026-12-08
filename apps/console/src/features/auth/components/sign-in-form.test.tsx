import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SignInForm, signInMessage } from './sign-in-form';

describe('signInMessage', () => {
  it('says the same thing for every credentials failure', () => {
    expect(signInMessage(401, 'INVALID_CREDENTIALS')).toBe('The email or password is not right.');
  });

  it('explains a deactivated account and a suspended Organization', () => {
    expect(signInMessage(403, 'ACCOUNT_DEACTIVATED')).toMatch(/deactivated/);
    expect(signInMessage(403, 'ORGANIZATION_SUSPENDED')).toMatch(/suspended/);
  });

  it('says so when the API cannot be reached', () => {
    expect(signInMessage(502, 'API_UNREACHABLE')).toMatch(/could not reach/);
  });
});

describe('SignInForm', () => {
  it('never puts the password in the address, even if submitted before the page has loaded its script', () => {
    render(<SignInForm />);
    expect(screen.getByRole('form', { name: 'Sign in' })).toHaveAttribute('method', 'post');
  });
});

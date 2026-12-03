import { expect } from '@playwright/test';
import { API_URL } from './env.js';

// A person signed in to the Console, as far as the API sees them: the Console
// shows what these `/internal` routes answer. The Console itself is not run.

/** The seed's Organization Admin of Acme Retail, an Organization no other spec here uses. */
const ADMIN = { email: 'admin@acme.paybridge.dev', password: 'paybridge-dev-password' };

type Mode = 'test' | 'live';

export async function signInToConsole() {
  const signIn = await fetch(`${API_URL}/internal/auth/sign-in`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(ADMIN),
  });
  expect(signIn.status, 'sign in').toBe(200);
  const { accessToken } = (await signIn.json()) as { accessToken: string };

  async function send<T>(method: string, mode: Mode, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${API_URL}/internal${path}`, {
      method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        'x-mode': mode,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    expect(res.ok, `${method} ${path}: ${res.status} ${text}`).toBe(true);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  return {
    get: <T = unknown>(mode: Mode, path: string) => send<T>('GET', mode, path),
    post: <T = unknown>(mode: Mode, path: string, body?: unknown) => send<T>('POST', mode, path, body),
  };
}

import { describe, expect, it } from 'vitest';
import { defaultMode } from './default-mode';

const BASE = 'http://api.internal:3000';

/** A fake API: who the token belongs to, and how many Live Payments it can see. */
function fakeApi(user: { role: string } | null, livePayments: number | 'refused') {
  const calls: { url: string; headers: Headers }[] = [];
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    calls.push({ url: url.toString(), headers });
    const { pathname } = new URL(url.toString());
    if (pathname === '/internal/auth/me') {
      return user ? Response.json({ id: 'u', email: 'u@x.test', name: 'U', organization: null, permissions: [], ...user }) : new Response(null, { status: 401 });
    }
    if (pathname === '/internal/payments') {
      if (livePayments === 'refused') return Response.json({ message: 'no' }, { status: 403 });
      const items = headers.get('x-mode') === 'live' ? Array.from({ length: livePayments }, (_, i) => ({ id: `p${i}` })) : [];
      return Response.json({ items, nextCursor: null });
    }
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe('defaultMode', () => {
  it('opens in Test when the Organization has no Live Payments', async () => {
    const api = fakeApi({ role: 'OPERATOR' }, 0);
    expect(await defaultMode(BASE, 'token', api.fetchImpl)).toBe('test');
    const list = api.calls.find((c) => c.url.includes('/internal/payments'));
    expect(list?.headers.get('authorization')).toBe('Bearer token');
  });

  it('opens in Live once the Organization has a Live Payment', async () => {
    expect(await defaultMode(BASE, 'token', fakeApi({ role: 'ORGANIZATION_ADMIN' }, 1).fetchImpl)).toBe('live');
  });

  it('opens a Super Admin in Live, whatever the Payments', async () => {
    expect(await defaultMode(BASE, 'token', fakeApi({ role: 'SUPER_ADMIN' }, 0).fetchImpl)).toBe('live');
  });

  it('falls back to Live when the API cannot tell', async () => {
    expect(await defaultMode(BASE, 'token', fakeApi(null, 0).fetchImpl)).toBe('live');
    expect(await defaultMode(BASE, 'token', fakeApi({ role: 'OPERATOR' }, 'refused').fetchImpl)).toBe('live');
    const unreachable = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    expect(await defaultMode(BASE, 'token', unreachable)).toBe('live');
  });
});

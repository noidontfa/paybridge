import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { proxy } = await import('./proxy');

/** The API as the proxy sees it: an Operator whose Organization has `livePayments` Live Payments. */
function stubApi(livePayments: number) {
  const fetchMock = vi.fn(async (url: string | URL) => {
    const { pathname } = new URL(url.toString());
    if (pathname === '/internal/auth/me') {
      return Response.json({ id: 'u', email: 'u@x.test', name: 'U', role: 'OPERATOR', organization: null, permissions: [] });
    }
    return Response.json({ items: Array.from({ length: livePayments }, () => ({})), nextCursor: null });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const page = (cookie: string) => new NextRequest('http://console.test/payments', { headers: { cookie } });

/** The Mode cookie the response sets, if any. */
const setMode = (response: Response) =>
  response.headers
    .getSetCookie()
    .find((c) => c.startsWith('pb_mode='))
    ?.split(';')[0];

describe('the page proxy and the Mode', () => {
  beforeEach(() => vi.stubEnv('CONSOLE_API_MOCKS', 'false'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('starts a User without a Mode cookie in Test when their Organization has no Live Payments', async () => {
    stubApi(0);
    const response = await proxy(page('pb_access=a'));
    expect(setMode(response)).toBe('pb_mode=test');
  });

  it('starts them in Live when it has Live Payments', async () => {
    stubApi(3);
    const response = await proxy(page('pb_access=a'));
    expect(setMode(response)).toBe('pb_mode=live');
  });

  it('keeps a Mode the User chose, without asking the API', async () => {
    const fetchMock = stubApi(0);
    const response = await proxy(page('pb_access=a; pb_mode=live'));
    expect(setMode(response)).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

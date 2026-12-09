import { describe, expect, it } from 'vitest';
import { forwardRealtimeTicket } from './realtime-ticket';

const session = {
  accessToken: 'access-2',
  refreshToken: 'refresh-2',
  expiresIn: 300,
  user: { id: 'u1', email: 'u@x.test', name: 'U', role: 'OPERATOR', organization: null, permissions: [] },
};

/** An API that issues a ticket, to a live access token or one from a refresh. */
function api(answer: () => Response = () => Response.json({ ticket: 'ticket-1' })) {
  const calls: { url: string; headers: Headers; method?: string }[] = [];
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: url.toString(), headers: new Headers(init?.headers), method: init?.method });
    if (url.toString().endsWith('/internal/auth/refresh')) return Response.json(session);
    return answer();
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const ask = (fetchImpl: typeof fetch, cookie: string) =>
  forwardRealtimeTicket(new Request('http://console.test/api/bff/internal/realtime/ticket', { method: 'POST', headers: { cookie } }), {
    baseUrl: 'http://api.internal:3000',
    fetch: fetchImpl,
  });

describe('the BFF ticket route', () => {
  it("asks the API with the session's token, Mode and Organization, and returns only the ticket", async () => {
    const { calls, fetchImpl } = api(() => Response.json({ ticket: 'ticket-1', accessToken: 'access-1' }, { headers: { 'x-token': 'access-1' } }));
    const org = '0197a000-0000-7000-8000-000000000002';

    const response = await ask(fetchImpl, `pb_access=access-1; pb_refresh=refresh-1; pb_mode=test; pb_org=${org}`);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://api.internal:3000/internal/realtime/ticket');
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.headers.get('authorization')).toBe('Bearer access-1');
    expect(calls[0]?.headers.get('x-mode')).toBe('test');
    expect(calls[0]?.headers.get('x-organization-id')).toBe(org);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ticket: 'ticket-1' });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify([...response.headers])).not.toContain('access-1');
  });

  it('keeps the refreshed session in cookies only, never in the body', async () => {
    const { fetchImpl } = api();

    const response = await ask(fetchImpl, 'pb_refresh=refresh-1');

    expect(await response.json()).toEqual({ ticket: 'ticket-1' });
    expect(response.headers.getSetCookie().join()).toContain('access-2');
    expect(response.headers.getSetCookie().every((cookie) => cookie.includes('HttpOnly'))).toBe(true);
  });

  it("passes the API's refusal through", async () => {
    const { fetchImpl } = api(() => Response.json({ code: 'ORGANIZATION_REQUIRED' }, { status: 403 }));

    const response = await ask(fetchImpl, 'pb_access=access-1');

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'ORGANIZATION_REQUIRED' });
  });

  it('answers SESSION_EXPIRED without a session, without asking the API', async () => {
    const { calls, fetchImpl } = api();

    const response = await ask(fetchImpl, '');

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(calls).toHaveLength(0);
  });

  it('answers 502 when the API gives no ticket', async () => {
    const { fetchImpl } = api(() => Response.json({ accessToken: 'access-1' }));

    const response = await ask(fetchImpl, 'pb_access=access-1');

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('access-1');
  });
});

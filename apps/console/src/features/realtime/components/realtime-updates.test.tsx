import type { RealtimeClientOptions, StartRealtimeClient } from '@paybridge/realtime/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { viewedOrganization } from '../utils/viewed-organization';
import { RealtimeUpdates, type RealtimeUpdatesProps } from './realtime-updates';

let issued = 0;
const server = setupServer(http.post('*/api/bff/internal/realtime/ticket', () => HttpResponse.json({ ticket: `ticket-${(issued += 1)}` })));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  issued = 0;
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => server.close());

/** Every client the Console has started, faked at its interface. */
function fakeClients() {
  const clients: { options: RealtimeClientOptions; stop: ReturnType<typeof vi.fn> }[] = [];
  const start: StartRealtimeClient = (options) => {
    const client = { options, stop: vi.fn() };
    clients.push(client);
    return client;
  };
  return { clients, start };
}

const queryClient = new QueryClient();

function element(props: Partial<RealtimeUpdatesProps>) {
  return (
    <QueryClientProvider client={queryClient}>
      <RealtimeUpdates url="ws://realtime.test" mode="live" organization="own" {...props} />
    </QueryClientProvider>
  );
}

describe("the Console's realtime client", () => {
  it('connects to the configured URL with a new ticket from the BFF each time', async () => {
    const { clients, start } = fakeClients();

    render(element({ start }));

    expect(clients).toHaveLength(1);
    const { options } = clients[0]!;
    expect(options.url).toBe('ws://realtime.test');
    expect(await options.fetchTicket()).toBe('ticket-1');
    expect(await options.fetchTicket()).toBe('ticket-2');
  });

  it.each([
    ['Mode', { mode: 'test' as const }],
    ['Organization', { organization: '0197a000-0000-7000-8000-000000000002' }],
  ])('is stopped and replaced when the %s on screen changes', (_, change) => {
    const { clients, start } = fakeClients();
    const view = render(element({ start }));

    view.rerender(element({ start }));
    expect(clients).toHaveLength(1);
    view.rerender(element({ start, ...change }));

    expect(clients).toHaveLength(2);
    expect(clients[0]!.stop).toHaveBeenCalled();
    expect(clients[1]!.stop).not.toHaveBeenCalled();
    view.unmount();
    expect(clients[1]!.stop).toHaveBeenCalled();
  });

  it("follows a Super Admin from one Organization to the next, then to all of them, with a ticket each time", async () => {
    const first = '0197a000-0000-7000-8000-000000000002';
    const second = '0197a000-0000-7000-8000-000000000003';
    const { clients, start } = fakeClients();
    const view = render(element({ start, organization: viewedOrganization('SUPER_ADMIN', first) }));

    view.rerender(element({ start, organization: viewedOrganization('SUPER_ADMIN', second) }));

    expect(clients).toHaveLength(2);
    expect(clients[0]!.stop).toHaveBeenCalled();
    expect(await clients[1]!.options.fetchTicket()).toBe('ticket-1');

    view.rerender(element({ start, organization: viewedOrganization('SUPER_ADMIN', 'all') }));

    expect(clients).toHaveLength(2);
    expect(clients[1]!.stop).toHaveBeenCalled();
  });

  it.each([
    ['the realtime URL is empty', { url: '' }],
    ['no single Organization is on screen', { organization: null }],
  ])('is not started when %s', (_, props) => {
    const { clients, start } = fakeClients();

    render(element({ start, ...props }));

    expect(clients).toHaveLength(0);
  });

  it('is a fake in mock mode, even with a URL: no socket and no ticket', async () => {
    const socket = vi.fn();
    vi.stubGlobal('WebSocket', socket);

    render(element({ mock: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(socket).not.toHaveBeenCalled();
    expect(issued).toBe(0);
  });
});

describe('the Organization on screen', () => {
  const id = '0197a000-0000-7000-8000-000000000002';

  it("is a User's own, whatever the switcher's cookie says", () => {
    expect(viewedOrganization('OPERATOR', undefined)).toBe('own');
    expect(viewedOrganization('ORGANIZATION_ADMIN', id)).toBe('own');
  });

  it("is a Super Admin's chosen one, and none while they view all of them", () => {
    expect(viewedOrganization('SUPER_ADMIN', id)).toBe(id);
    expect(viewedOrganization('SUPER_ADMIN', 'all')).toBeNull();
    expect(viewedOrganization('SUPER_ADMIN', undefined)).toBeNull();
  });
});

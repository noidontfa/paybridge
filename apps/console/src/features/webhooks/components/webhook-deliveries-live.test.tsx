import type { RealtimeClientOptions, StartRealtimeClient } from '@paybridge/realtime/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { delay } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RealtimeUpdates } from '@/features/realtime/components/realtime-updates';
import type { WebhookDeliveryDetail } from '@/features/webhooks/api/webhook-deliveries';
import { createHandlers } from '@/mocks/handlers';
import { MockStore } from '@/mocks/store';
import { resetNavigation } from '@/test/fake-navigation';
import { WebhookDeliveriesScreen } from './webhook-deliveries-screen';
import { WebhookDeliveryDetailScreen } from './webhook-delivery-detail-screen';

vi.mock('next/navigation', async () => await import('@/test/fake-navigation'));

const NOW = new Date();
const store = new MockStore(NOW);
const server = setupServer(...createHandlers({ baseUrl: '*/api/bff', store }));
let reads: string[] = [];

beforeAll(() => {
  server.events.on('request:start', ({ request }) => {
    reads.push(new URL(request.url).pathname.replace('/api/bff/internal', ''));
  });
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  resetNavigation('/webhooks/deliveries');
  const at = new Date(NOW.getTime() - 60_000).toISOString();
  store.webhookEndpoints.length = 0;
  store.webhookDeliveries.length = 0;
  store.webhookDeliveries.push({
    id: 'del-1',
    endpoint: { id: 'ep-1', url: 'https://erp.example.test/hook' },
    eventId: 'evt-1',
    eventKind: 'payment.succeeded',
    paymentId: 'pay-1',
    status: 'PENDING',
    attempts: 1,
    lastAttemptAt: at,
    lastHttpStatus: 500,
    createdAt: at,
    eventCreatedAt: at,
    history: [{ id: 'att-1', attemptedAt: at, succeeded: false, httpStatus: 500, durationMs: 90, responseBody: null, error: 'HTTP 500', triggeredBy: null }],
  });
  reads = [];
});
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

/** What the webhooks module does elsewhere: a later attempt delivers it. */
function deliver() {
  const row: WebhookDeliveryDetail = store.webhookDeliveries[0]!;
  const at = new Date().toISOString();
  row.status = 'SUCCEEDED';
  row.attempts = 2;
  row.lastHttpStatus = 200;
  row.history.unshift({ id: 'att-2', attemptedAt: at, succeeded: true, httpStatus: 200, durationMs: 40, responseBody: 'ok', error: null, triggeredBy: null });
}

let page: RealtimeClientOptions | undefined;
const start: StartRealtimeClient = (options) => ((page = options), { stop: () => {} });

function renderLive(view: React.ReactNode) {
  page = undefined;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RealtimeUpdates url="ws://realtime.test" mode="live" organization="own" start={start} />
      {view}
    </QueryClientProvider>,
  );
}

const table = () => screen.getByRole('table', { name: 'Webhook deliveries' });
const row = async () => (await within(table()).findByText('payment.succeeded')).closest('tr')!;
const finished = (id: string) => act(() => page!.onUpdate({ kind: 'webhook-delivery.finished', id }));

describe('the Webhook deliveries list, live', () => {
  it('shows the new status when a delivery finishes', async () => {
    renderLive(<WebhookDeliveriesScreen />);
    expect(await row()).toHaveTextContent('Pending');

    deliver();
    finished('del-1');

    await waitFor(async () => expect(await row()).toHaveTextContent('Delivered'));
  });

  it('reads again after a reconnect', async () => {
    renderLive(<WebhookDeliveriesScreen />);
    expect(await row()).toHaveTextContent('Pending');

    deliver();
    act(() => page!.onReconnected());

    await waitFor(async () => expect(await row()).toHaveTextContent('Delivered'));
  });

  it('reads about every 30 seconds without an update', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderLive(<WebhookDeliveriesScreen />);
    await row();
    reads = [];

    deliver();
    await act(() => vi.advanceTimersByTimeAsync(35_000));

    await waitFor(async () => expect(await row()).toHaveTextContent('Delivered'));
    expect(reads).toContain('/webhook-deliveries');
  });
});

describe("a Webhook delivery's detail page, live", () => {
  it('reads the delivery again when it finishes', async () => {
    renderLive(<WebhookDeliveryDetailScreen id="del-1" />);
    await screen.findByText('payment.succeeded');
    reads = [];

    deliver();
    finished('del-1');

    await waitFor(() => expect(reads).toContain('/webhook-deliveries/del-1'));
    await act(() => delay(50));
    expect(screen.getAllByText(/200/).length).toBeGreaterThan(0);
  });
});

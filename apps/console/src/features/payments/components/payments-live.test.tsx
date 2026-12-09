import type { RealtimeClientOptions, StartRealtimeClient } from '@paybridge/realtime/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { delay, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RealtimeUpdates } from '@/features/realtime/components/realtime-updates';
import { createHandlers } from '@/mocks/handlers';
import { MockStore } from '@/mocks/store';
import { resetNavigation } from '@/test/fake-navigation';
import { PaymentDetailScreen } from './payment-detail-screen';
import { PaymentsScreen } from './payments-screen';

vi.mock('next/navigation', async () => await import('@/test/fake-navigation'));

const NOW = new Date();
const store = new MockStore(NOW);
const server = setupServer(...createHandlers({ baseUrl: '*/api/bff', store }));

/** Reads of the API the page has made, as `/payments/pay-1`. */
let reads: string[] = [];

beforeAll(() => {
  server.events.on('request:start', ({ request }) => {
    reads.push(new URL(request.url).pathname.replace('/api/bff/internal', ''));
  });
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  resetNavigation('/payments');
  const createdAt = new Date(NOW.getTime() - 60_000).toISOString();
  store.payments.length = 0;
  store.attempts.length = 0;
  store.payments.push({
    id: 'pay-1',
    upstreamReference: 'order-1',
    amount: '150000',
    currency: 'VND',
    status: 'PENDING',
    expiresAt: new Date(NOW.getTime() + 3_600_000).toISOString(),
    createdAt,
    updatedAt: createdAt,
  });
  reads = [];
});
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

/** What Core does elsewhere: the Payment succeeds on a new attempt. */
function succeed() {
  const at = new Date().toISOString();
  store.payments[0]!.status = 'SUCCEEDED';
  store.attempts.push({ id: 'att-new', paymentId: 'pay-1', gatewayId: 'fake', status: 'SUCCEEDED', providerRef: 'FAKE-NEW', refundRequired: false, createdAt: at, updatedAt: at });
}

/** A realtime client faked at its interface: the test speaks for the realtime app. */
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

const table = () => screen.getByRole('table', { name: 'Payments' });
const rowOf = async (reference: string) => (await within(table()).findByText(reference)).closest('tr')!;
const paymentChanged = (id: string) => act(() => page!.onUpdate({ kind: 'payment.changed', id }));

describe('the Payments list, live', () => {
  it('shows the new status when a Payment changes', async () => {
    renderLive(<PaymentsScreen />);
    expect(await rowOf('order-1')).toHaveTextContent('Pending');

    succeed();
    paymentChanged('pay-1');

    await waitFor(async () => expect(await rowOf('order-1')).toHaveTextContent('Succeeded'));
  });

  it('reads again after a reconnect', async () => {
    renderLive(<PaymentsScreen />);
    expect(await rowOf('order-1')).toHaveTextContent('Pending');

    succeed();
    act(() => page!.onReconnected());

    await waitFor(async () => expect(await rowOf('order-1')).toHaveTextContent('Succeeded'));
  });

  it('reads once more, not once per update, for updates arriving while it is reading', async () => {
    renderLive(<PaymentsScreen />);
    await rowOf('order-1');
    // Slow from here on; falls through to the mock API afterwards.
    server.use(
      http.get('*/api/bff/internal/payments', async () => {
        await delay(100);
      }),
    );
    reads = [];

    paymentChanged('pay-1');
    await waitFor(() => expect(reads).toContain('/payments'));
    succeed();
    for (let update = 0; update < 3; update += 1) {
      paymentChanged('pay-1');
      await act(() => delay(10));
    }

    await waitFor(async () => expect(await rowOf('order-1')).toHaveTextContent('Succeeded'));
    await act(() => delay(300));
    expect(reads.filter((path) => path === '/payments')).toHaveLength(2);
  });
});

describe("a Payment's detail page, live", () => {
  it('shows the new status and attempt when its Payment changes', async () => {
    renderLive(<PaymentDetailScreen id="pay-1" />);
    expect(await screen.findByText('order-1')).toBeInTheDocument();
    expect(screen.queryByText('FAKE-NEW')).not.toBeInTheDocument();

    succeed();
    paymentChanged('pay-1');

    expect(await screen.findByText('FAKE-NEW')).toBeInTheDocument();
    expect(screen.getAllByText('Succeeded').length).toBeGreaterThan(0);
  });

  it('is not read again when another Payment changes', async () => {
    renderLive(<PaymentDetailScreen id="pay-1" />);
    await screen.findByText('order-1');
    reads = [];

    paymentChanged('pay-2');
    await act(() => delay(100));

    expect(reads).not.toContain('/payments/pay-1');
  });

  it('reads again after a reconnect', async () => {
    renderLive(<PaymentDetailScreen id="pay-1" />);
    await screen.findByText('order-1');

    succeed();
    act(() => page!.onReconnected());

    expect(await screen.findByText('FAKE-NEW')).toBeInTheDocument();
  });
});

// The safety net for a lost update or a blocked WebSocket: the same slow rate
// whatever the socket does.
describe('polling', () => {
  it.each([
    ['connected', () => act(() => page!.onConnectionChange(true))],
    ['disconnected', () => act(() => page!.onConnectionChange(false))],
  ])('reads the list and the detail about every 30 seconds while %s', async (_, connection) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderLive(
      <>
        <PaymentsScreen />
        <PaymentDetailScreen id="pay-1" />
      </>,
    );
    await screen.findByRole('table', { name: 'Payments' });
    await rowOf('order-1');
    await waitFor(() => expect(reads).toContain('/payments/pay-1'));
    connection();
    reads = [];

    await act(() => vi.advanceTimersByTimeAsync(25_000));
    expect(reads).not.toContain('/payments');
    expect(reads).not.toContain('/payments/pay-1');

    succeed();
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(reads.filter((path) => path === '/payments')).toHaveLength(1);
    expect(reads.filter((path) => path === '/payments/pay-1')).toHaveLength(1);
    await waitFor(async () => expect(await rowOf('order-1')).toHaveTextContent('Succeeded'));
  });
});

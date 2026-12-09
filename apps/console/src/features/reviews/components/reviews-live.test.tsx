import type { RealtimeClientOptions, StartRealtimeClient } from '@paybridge/realtime/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { delay } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperatorProvider } from '@/features/auth/components/operator-provider';
import { RealtimeUpdates } from '@/features/realtime/components/realtime-updates';
import { createHandlers } from '@/mocks/handlers';
import { MockStore, type MockAttempt } from '@/mocks/store';
import { resetNavigation } from '@/test/fake-navigation';
import { ExceptionsScreen } from './exceptions-screen';
import { ReviewDetail } from './review-detail';

vi.mock('next/navigation', async () => await import('@/test/fake-navigation'));

const NOW = new Date();
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR).toISOString();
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

function addReview(n: string, hoursOpen: number) {
  store.payments.push({
    id: `pay-${n}`,
    upstreamReference: `order-${n}`,
    amount: '100000',
    currency: 'VND',
    status: 'PENDING',
    expiresAt: ago(-1),
    createdAt: ago(hoursOpen + 1),
    updatedAt: ago(hoursOpen),
  });
  store.attempts.push(openAttempt(n, hoursOpen));
}

const openAttempt = (n: string, hoursOpen: number): MockAttempt => ({
  id: `att-${n}`,
  paymentId: `pay-${n}`,
  gatewayId: 'stripe',
  status: 'REQUIRES_REVIEW',
  providerRef: `ref-${n}`,
  reviewReason: 'AMBIGUOUS_PROVIDER_STATUS',
  reviewOpenedAt: ago(hoursOpen),
  refundRequired: false,
  createdAt: ago(hoursOpen + 0.5),
  updatedAt: ago(hoursOpen),
});

beforeEach(() => {
  resetNavigation('/exceptions');
  store.payments.length = 0;
  store.attempts.length = 0;
  addReview('first', 100);
  reads = [];
});
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

/** What Core does elsewhere: a Review opens. */
const openSecond = () => addReview('second', 1);
/** What Core or a colleague does elsewhere: the Review closes. */
const closeFirst = () => {
  store.attempts.find((a) => a.id === 'att-first')!.status = 'FAILED';
};

/** A realtime client faked at its interface: the test speaks for the realtime app. */
let page: RealtimeClientOptions | undefined;
const start: StartRealtimeClient = (options) => ((page = options), { stop: () => {} });

function renderLive(view: React.ReactNode) {
  page = undefined;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OperatorProvider operator={{ id: 'operator', name: 'Operator' }}>
        <RealtimeUpdates url="ws://realtime.test" mode="live" organization="own" start={start} />
        {view}
      </OperatorProvider>
    </QueryClientProvider>,
  );
}

const reviewChanged = (id: string) => act(() => page!.onUpdate({ kind: 'review.changed', id }));
const rows = () =>
  within(screen.getByRole('table', { name: 'Exceptions' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getByText(/^order-/).textContent);

describe('the Exceptions list, live', () => {
  it('shows a Review as soon as it opens', async () => {
    renderLive(<ExceptionsScreen />);
    await screen.findByText('order-first');
    expect(rows()).toEqual(['order-first']);

    openSecond();
    reviewChanged('att-second');

    await waitFor(() => expect(rows()).toEqual(['order-first', 'order-second']));
  });

  it('takes a Review off the open list as soon as it closes', async () => {
    renderLive(<ExceptionsScreen />);
    await screen.findByText('order-first');

    closeFirst();
    reviewChanged('att-first');

    expect(await screen.findByText('No open Reviews')).toBeInTheDocument();
  });

  it('reads again after a reconnect', async () => {
    renderLive(<ExceptionsScreen />);
    await screen.findByText('order-first');

    openSecond();
    act(() => page!.onReconnected());

    await waitFor(() => expect(rows()).toEqual(['order-first', 'order-second']));
  });

  it('reads about every 30 seconds whatever the socket does', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderLive(<ExceptionsScreen />);
    await screen.findByText('order-first');
    await act(() => delay(50));
    reads = [];

    await act(() => vi.advanceTimersByTimeAsync(25_000));
    expect(reads).not.toContain('/reviews');

    openSecond();
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(reads.filter((path) => path === '/reviews')).toHaveLength(1);
    await waitFor(() => expect(rows()).toEqual(['order-first', 'order-second']));
  });
});

describe("a Review's detail, live", () => {
  it('shows the Review as resolved when someone else resolves it, without a reload', async () => {
    renderLive(<ReviewDetail paymentId="pay-first" transactionId="att-first" />);
    const review = await screen.findByRole('group', { name: 'Review' });
    expect(within(review).getByText(/Open for/)).toBeInTheDocument();

    closeFirst();
    reviewChanged('att-first');

    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Review' })).getByText(/Opened/)).toBeInTheDocument());
    expect(within(screen.getByRole('group', { name: 'Review' })).queryByText(/Open for/)).not.toBeInTheDocument();
  });

  it('reads again after a reconnect', async () => {
    renderLive(<ReviewDetail paymentId="pay-first" transactionId="att-first" />);
    await screen.findByText(/Open for/);

    closeFirst();
    act(() => page!.onReconnected());

    expect(await screen.findByText(/Opened/)).toBeInTheDocument();
  });
});

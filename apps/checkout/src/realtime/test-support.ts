// For the tests of the pages that follow a Payment: the realtime client faked
// at its interface, and the API's checkout endpoints faked at `fetch`.
import type {
  RealtimeClientOptions,
  StartRealtimeClient,
} from '@paybridge/realtime/client';
import type { CheckoutPayment } from '../shared/api';

export interface FakeRealtime {
  readonly start: StartRealtimeClient;
  /** What each client was started with. */
  readonly clients: RealtimeClientOptions[];
  /** The only client's options: call its callbacks as the app would. */
  readonly page: RealtimeClientOptions;
  readonly stop: ReturnType<typeof vi.fn<() => void>>;
}

export function fakeRealtime(): FakeRealtime {
  const clients: RealtimeClientOptions[] = [];
  const stop = vi.fn<() => void>();
  return {
    clients,
    stop,
    start: (options) => {
      clients.push(options);
      return { stop };
    },
    get page() {
      expect(clients).toHaveLength(1);
      return clients[0]!;
    },
  };
}

export const aPayment = (
  change: Partial<CheckoutPayment> = {},
): CheckoutPayment => ({
  id: 'payment-1',
  status: 'PENDING',
  amount: '199000',
  currency: 'VND',
  expiresAt: '2026-12-09T11:00:00.000Z',
  pricingPlan: { id: 'plan-1', name: 'Pro' },
  returnUrls: { successUrl: null, cancelUrl: null },
  returnContext: null,
  attempt: {
    id: 'attempt-1',
    gatewayId: 'fake-qr',
    status: 'PENDING',
    nextAction: { type: 'QR_CODE', payload: 'qr' },
  },
  ...change,
});

export const answer = (body: unknown, status = 200) =>
  ({
    ok: status < 300,
    status,
    json: () => Promise.resolve(body),
  }) as Response;

export interface FakeApi {
  /** The Payment as the API has it now; every answer carries a new ticket. */
  payment: CheckoutPayment;
  /** How many times the Payment was read. */
  reads: number;
  /** Replaces the answer to a read. */
  onRead: (() => Promise<Response>) | null;
  /** False: an API that gives no ticket. */
  tickets: boolean;
}

/** Stubs `fetch` with the checkout endpoints of one Payment. */
export function fakeApi(payment: CheckoutPayment = aPayment()): FakeApi {
  const api: FakeApi = { payment, reads: 0, onRead: null, tickets: true };
  let signed = 0;
  const current = () => ({
    ...api.payment,
    ...(api.tickets ? { realtimeTicket: `ticket-${++signed}` } : {}),
  });
  vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) => {
    const path = new URL(input).pathname;
    if (path.includes('/pricing-tables/')) {
      return Promise.resolve(
        answer({
          id: 'table-1',
          mainColor: '#000000',
          theme: 'light',
          language: 'en',
          buttonText: 'Buy',
          plans: [
            {
              id: 'plan-1',
              name: 'Pro',
              amount: '199000',
              currency: 'VND',
              gateways: [{ id: 'fake-qr' }],
              buyable: true,
            },
          ],
        }),
      );
    }
    if (path === '/api/checkout/payments' && init?.method === 'POST') {
      return Promise.resolve(answer(current(), 201));
    }
    if (path.endsWith('/attempts')) {
      return Promise.resolve(
        answer({ attempt: api.payment.attempt, payment: current() }, 201),
      );
    }
    if (path === `/api/checkout/payments/${payment.id}`) {
      api.reads += 1;
      return api.onRead?.() ?? Promise.resolve(answer(current()));
    }
    if (path === '/api/checkout/frame') {
      return Promise.resolve(
        answer({ allowedOrigins: ['https://shop.example.com'] }),
      );
    }
    // Payment Core's browser-return route: its answer is not read.
    return Promise.resolve(answer(null));
  });
  return api;
}

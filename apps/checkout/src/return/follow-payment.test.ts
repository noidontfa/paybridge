import {
  aPayment,
  answer,
  fakeApi,
  fakeRealtime,
} from '../realtime/test-support';
import { followPayment, type ReturnView } from './follow-payment';

// The return page waiting for its Payment to end: when it reads it again and
// when it gives up, with the realtime client faked at its interface.

const SHOP = 'https://shop.example.com';
const REALTIME = 'wss://realtime.paybridge.test';
const UPDATE = { kind: 'payment.changed', id: 'payment-1' } as const;
const FORWARD = `${SHOP}/?paymentId=payment-1`;

let views: ReturnView[];
let forwarded: string[];
let gone: AbortController;

const later = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const shown = () => views.at(-1)!;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  views = [];
  forwarded = [];
  gone = new AbortController();
  vi.stubGlobal('window', {
    location: { replace: (url: string) => forwarded.push(url) },
  });
});
afterEach(() => {
  gone.abort();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The return page opened for the Payment the fake API holds. */
async function follow(realtimeUrl: string | null = REALTIME) {
  const realtime = fakeRealtime();
  void followPayment({
    link: {
      paymentId: 'payment-1',
      publishableKey: 'pb_pk_test_key',
      hostOrigin: SHOP,
      language: 'en',
    },
    apiUrl: 'https://api.paybridge.test',
    realtimeUrl,
    startRealtime: realtime.start,
    show: (view) => views.push(view),
    signal: gone.signal,
  });
  await later();
  return realtime;
}

describe('with a realtime app', () => {
  it('connects with the ticket of its Payment, then with one read anew each time', async () => {
    const api = fakeApi();
    const realtime = await follow();

    expect(realtime.page.url).toBe(REALTIME);
    expect(await realtime.page.fetchTicket()).toBe('ticket-1');
    expect(api.reads).toBe(1);
    expect(await realtime.page.fetchTicket()).toBe('ticket-2');
    expect(api.reads).toBe(2);
  });

  it('forwards the Customer as soon as a Realtime Update says the Payment ended', async () => {
    const api = fakeApi();
    const realtime = await follow();
    realtime.page.onConnectionChange(true);
    await later();

    api.payment = aPayment({ status: 'SUCCEEDED' });
    realtime.page.onUpdate(UPDATE);
    await later();

    expect(shown()).toMatchObject({ kind: 'finished', outcome: 'succeeded' });
    expect(realtime.stop).toHaveBeenCalled();
    await later(2_500);
    expect(forwarded).toEqual([FORWARD]);
  });

  it('polls every 30 seconds while connected, and every 2 seconds while not', async () => {
    const api = fakeApi();
    const realtime = await follow();
    expect(api.reads).toBe(1);
    await later(2_000);
    expect(api.reads).toBe(2);

    realtime.page.onConnectionChange(true);
    await later();
    expect(api.reads).toBe(3);
    await later(29_999);
    expect(api.reads).toBe(3);
    await later(1);
    expect(api.reads).toBe(4);
    realtime.page.onReconnected();
    await later();
    expect(api.reads).toBe(5);

    realtime.page.onConnectionChange(false);
    await later(2_000);
    expect(api.reads).toBe(6);
  });

  it('still gives up after 5 minutes while connected', async () => {
    const api = fakeApi();
    const realtime = await follow();
    realtime.page.onConnectionChange(true);
    await later();
    // Out of step with the 30 seconds.
    await later(17_000);
    realtime.page.onUpdate(UPDATE);
    await later();

    await later(5 * 60_000 - 17_000);
    expect(shown()).toMatchObject({ kind: 'processing', gaveUp: false });
    await later(2_000);

    expect(shown()).toMatchObject({ kind: 'processing', gaveUp: true });
    expect(realtime.stop).toHaveBeenCalled();
    const reads = api.reads;
    await later(60_000);
    expect(api.reads).toBe(reads);
  });

  it('starts no client for a Payment that has already ended', async () => {
    fakeApi(aPayment({ status: 'SUCCEEDED' }));
    const realtime = await follow();

    expect(shown().kind).toBe('finished');
    expect(realtime.clients).toHaveLength(0);
  });

  it('stops listening once the Payment cannot be read', async () => {
    const api = fakeApi();
    const realtime = await follow();
    api.onRead = () =>
      Promise.resolve(
        answer(
          { code: 'CHECKOUT_UNAVAILABLE', details: { reason: 'GONE' } },
          422,
        ),
      );

    await later(2_000);

    expect(shown().kind).toBe('unavailable');
    expect(realtime.stop).toHaveBeenCalled();
  });

  it('stops listening and reading once the page is gone', async () => {
    const api = fakeApi();
    const realtime = await follow();

    gone.abort();
    await later(60_000);

    expect(realtime.stop).toHaveBeenCalled();
    expect(api.reads).toBe(1);
  });
});

describe('without a realtime app', () => {
  it('starts no client, polls every 2 seconds and gives up after 5 minutes, as before', async () => {
    const api = fakeApi();
    const realtime = await follow(null);

    await later(5 * 60_000);
    expect(shown()).toMatchObject({ kind: 'processing', gaveUp: false });
    expect(api.reads).toBe(151);
    await later(2_000);

    expect(realtime.clients).toHaveLength(0);
    expect(shown()).toMatchObject({ kind: 'processing', gaveUp: true });
    expect(api.reads).toBe(152);
  });
});

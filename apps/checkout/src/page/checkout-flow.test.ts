import {
  aPayment,
  answer,
  fakeApi,
  fakeRealtime,
} from '../realtime/test-support';
import { fromSdk } from '../shared/messages';
import { openCheckout, type CheckoutView } from './checkout-flow';

// The checkout window waiting for its Payment to end: when it reads it again,
// with the realtime client faked at its interface.

const SHOP = 'https://shop.example.com';
const REALTIME = 'wss://realtime.paybridge.test';
const UPDATE = { kind: 'payment.changed', id: 'payment-1' } as const;

let posted: { type: string }[];
let views: CheckoutView[];
let gone: AbortController;

const later = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const shown = () => views.at(-1)!;
const posts = (type: string) => posted.filter((m) => m.type === type);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  posted = [];
  views = [];
  gone = new AbortController();
});
afterEach(() => {
  gone.abort();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The page opened by the SDK, up to the QR code of its started Payment. */
async function open(realtimeUrl: string | null = REALTIME) {
  const realtime = fakeRealtime();
  const host = {
    postMessage: (message: { type: string }) => posted.push(message),
  };
  const page = Object.assign(new EventTarget(), { parent: host });
  vi.stubGlobal('window', page);
  openCheckout({
    publishableKey: 'pb_pk_test_key',
    hostOrigin: SHOP,
    checkoutUrl: 'https://checkout.paybridge.test',
    apiUrl: 'https://api.paybridge.test',
    realtimeUrl,
    startRealtime: realtime.start,
    show: (screen) => views.push(screen.view),
    signal: gone.signal,
  });
  page.dispatchEvent(
    Object.defineProperties(new Event('message'), {
      origin: { value: SHOP },
      source: { value: host },
      data: {
        value: fromSdk({
          type: 'init',
          tableId: 'table-1',
          planId: 'plan-1',
          language: 'en',
        }),
      },
    }),
  );
  await later();
  expect(shown().kind).toBe('attempt');
  return realtime;
}

describe('with a realtime app', () => {
  it('connects with the ticket of its Payment, then with one read anew each time', async () => {
    const api = fakeApi();
    const realtime = await open();

    expect(realtime.page.url).toBe(REALTIME);
    expect(await realtime.page.fetchTicket()).toBe('ticket-1');
    expect(api.reads).toBe(0);
    expect(await realtime.page.fetchTicket()).toBe('ticket-2');
    expect(await realtime.page.fetchTicket()).toBe('ticket-3');
    expect(api.reads).toBe(2);
  });

  it('shows the result as soon as a Realtime Update says the Payment changed', async () => {
    const api = fakeApi();
    const realtime = await open();
    realtime.page.onConnectionChange(true);
    await later();

    api.payment = aPayment({ status: 'SUCCEEDED' });
    realtime.page.onUpdate(UPDATE);
    await later();

    expect(shown()).toMatchObject({ kind: 'result', status: 'SUCCEEDED' });
    expect(posts('success')).toHaveLength(1);
    expect(realtime.stop).toHaveBeenCalled();
  });

  it('reads the Payment on connecting and again on every reconnect', async () => {
    const api = fakeApi();
    const realtime = await open();

    realtime.page.onConnectionChange(true);
    await later();
    expect(api.reads).toBe(1);

    realtime.page.onReconnected();
    await later();
    expect(api.reads).toBe(2);
  });

  it('polls every 30 seconds while connected, and every 2 seconds while not', async () => {
    const api = fakeApi();
    const realtime = await open();

    await later(2_000);
    expect(api.reads).toBe(1);

    realtime.page.onConnectionChange(true);
    await later();
    expect(api.reads).toBe(2);
    await later(29_999);
    expect(api.reads).toBe(2);
    await later(1);
    expect(api.reads).toBe(3);

    await later(10_000);
    realtime.page.onConnectionChange(false);
    await later(1_999);
    expect(api.reads).toBe(3);
    await later(1);
    expect(api.reads).toBe(4);
    await later(2_000);
    expect(api.reads).toBe(5);
  });

  it('reads once more after a read during which updates arrived, and keeps one rhythm', async () => {
    const api = fakeApi();
    const realtime = await open();
    realtime.page.onConnectionChange(true);
    await later();
    let release!: () => void;
    api.onRead = () =>
      new Promise((resolve) => {
        release = () => resolve(answer(aPayment()));
      });
    realtime.page.onUpdate(UPDATE);
    await later();
    realtime.page.onUpdate(UPDATE);
    realtime.page.onUpdate(UPDATE);
    await later();
    expect(api.reads).toBe(2);

    api.onRead = null;
    release();
    await later();
    expect(api.reads).toBe(3);

    await later(60_000);
    expect(api.reads).toBe(5);
  });

  it('stops listening once the page is gone', async () => {
    const api = fakeApi();
    const realtime = await open();

    gone.abort();
    await later(60_000);

    expect(realtime.stop).toHaveBeenCalled();
    expect(api.reads).toBe(0);
  });

  it('stops listening once the checkout cannot go on', async () => {
    const api = fakeApi();
    const realtime = await open();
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
    await later(60_000);
    expect(api.reads).toBe(1);
  });

  it('tells the host page of the end once, though a read and an attempt both see it', async () => {
    const api = fakeApi();
    await open();
    let release!: () => void;
    api.onRead = () =>
      new Promise((resolve) => {
        release = () => resolve(answer(aPayment({ status: 'SUCCEEDED' })));
      });
    await later(2_000);
    const view = shown();
    if (view.kind !== 'attempt') throw new Error(view.kind);

    view.chooseAnother();
    const choice = shown();
    if (choice.kind !== 'choice') throw new Error(choice.kind);
    api.payment = aPayment({ status: 'SUCCEEDED' });
    choice.choose('fake-qr');
    await later();
    release();
    await later();

    expect(posts('success')).toHaveLength(1);
  });
});

describe('without a realtime app', () => {
  it('starts no client when none is named, and polls every 2 seconds as before', async () => {
    const api = fakeApi();
    const realtime = await open(null);

    await later(10_000);

    expect(realtime.clients).toHaveLength(0);
    expect(api.reads).toBe(5);
  });

  it('starts no client for a Payment that came without a ticket', async () => {
    const api = fakeApi();
    api.tickets = false;
    const realtime = await open();

    await later(4_000);

    expect(realtime.clients).toHaveLength(0);
    expect(api.reads).toBe(2);
  });
});

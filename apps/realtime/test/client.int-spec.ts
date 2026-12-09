// The shared browser client (`@paybridge/realtime/client`) against the app.
import type { AddressInfo } from 'node:net';
import { CLOSE_CODES, organizationRoom } from '@paybridge/realtime/contract';
import {
  startRealtimeClient,
  type RealtimeClient,
  type RealtimeClientOptions,
} from '@paybridge/realtime/client';
import { WebSocketServer, type WebSocket as ServerSocket } from 'ws';
import {
  startTestRealtime,
  startTestSigner,
  webSocketFrom,
  type TestRealtime,
  type TestSigner,
} from '../src/testing/harness.js';
import { update } from './support/socket.js';

/** The harness's socket class, typed as the browser's. */
const socketFrom = (origin?: string) =>
  webSocketFrom(origin) as unknown as typeof WebSocket;

describe('the browser client', () => {
  const clients: RealtimeClient[] = [];
  // Outlives the app, which some tests restart.
  let signer: TestSigner;
  let realtime: TestRealtime;

  beforeAll(async () => {
    signer = await startTestSigner();
    realtime = await startTestRealtime({ signer });
  });
  afterAll(async () => {
    await realtime.close();
    await signer.close();
  });
  afterEach(() => {
    for (const client of clients.splice(0)) client.stop();
  });

  /** A page of one Organization's Console, and all its client told it. */
  function openPage(options: Partial<RealtimeClientOptions> = {}) {
    const organizationId = `org-${Math.random()}`;
    const told: unknown[] = [];
    const tickets: string[] = [];
    const client = startRealtimeClient({
      url: realtime.url,
      WebSocket: socketFrom(),
      fetchTicket: async () => {
        const ticket = realtime.signer.consoleTicket({
          organizationId,
          mode: 'TEST',
        });
        tickets.push(ticket);
        return ticket;
      },
      onUpdate: (received) => told.push(received),
      onReconnected: () => told.push('reconnected'),
      onConnectionChange: (connected) =>
        told.push(connected ? 'connected' : 'disconnected'),
      ...options,
    });
    clients.push(client);
    return {
      client,
      told,
      tickets,
      room: organizationRoom(organizationId, 'TEST'),
      /** Resolves once the client has told the page exactly this. */
      hears: (...expected: unknown[]) =>
        vi.waitFor(() => expect(told).toEqual(expected), { timeout: 5_000 }),
    };
  }

  it('authenticates with its first message and reports each update as kind and id', async () => {
    const urls: string[] = [];
    const Recording = class extends webSocketFrom() {
      constructor(url: string | URL) {
        super(url);
        urls.push(String(url));
      }
    };
    const page = openPage({
      WebSocket: Recording as unknown as typeof WebSocket,
    });
    await page.hears('connected');

    await realtime.publish(
      update(page.room, 'pay-1'),
      update(page.room, 'pay-2'),
    );

    await page.hears(
      'connected',
      { kind: 'payment.changed', id: 'pay-1' },
      { kind: 'payment.changed', id: 'pay-2' },
    );
    // The ticket is nowhere in the address.
    expect(urls).toEqual([realtime.url]);
  });

  /** Stops the app, as a deploy does, and starts it again where it was. */
  async function restart(): Promise<void> {
    const { port, channel } = realtime;
    await realtime.close();
    realtime = await startTestRealtime({ signer, port, channel });
  }

  it('reconnects with a fresh ticket after every disconnect and says so', async () => {
    const page = openPage();
    await page.hears('connected');

    await restart();
    await page.hears('connected', 'disconnected', 'connected', 'reconnected');
    await restart();
    await page.hears(
      'connected',
      'disconnected',
      'connected',
      'reconnected',
      'disconnected',
      'connected',
      'reconnected',
    );

    // Each connection used a ticket of its own: a used one is refused.
    expect(new Set(page.tickets).size).toBe(page.tickets.length);
    await realtime.publish(update(page.room, 'pay-3'));
    await vi.waitFor(() =>
      expect(page.told.at(-1)).toEqual({
        kind: 'payment.changed',
        id: 'pay-3',
      }),
    );
  });

  const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

  it('fetches a new ticket and retries when one is refused', async () => {
    let fetched = 0;
    const page = openPage({
      fetchTicket: async () =>
        ++fetched === 1
          ? 'not-a-ticket'
          : signer.checkoutTicket({ paymentId: 'pay-4' }),
    });

    // The page has been without realtime, so it is told to read again.
    await page.hears('connected', 'reconnected');
    expect(fetched).toBe(2);
  });

  it('says it reconnected when the first attempt fails before any socket and a later one succeeds', async () => {
    let fetched = 0;
    const page = openPage({
      fetchTicket: async () => {
        if (++fetched === 1) throw new Error('ticket endpoint down');
        return signer.checkoutTicket({ paymentId: 'pay-5' });
      },
    });

    await page.hears('connected', 'reconnected');
    expect(fetched).toBe(2);
  });

  it('gives up when its origin is refused', async () => {
    const page = openPage({ WebSocket: socketFrom('http://elsewhere.test') });
    await vi.waitFor(() => expect(page.tickets).toHaveLength(1));

    // Longer than the first retry would take.
    await pause(1_500);

    expect(page.tickets).toHaveLength(1);
    expect(page.told).toEqual([]);
  });

  it('reconnects at once, with a fresh ticket, when the socket has lived its life', async () => {
    const app = await standIn();
    vi.spyOn(Math, 'random').mockReturnValue(1); // a retry would take 1s
    const page = openPage({ url: app.url });
    await page.hears('connected');

    const closed = Date.now();
    app.sockets[0]!.close(CLOSE_CODES.lifetimeEnded);
    await page.hears('connected', 'disconnected', 'connected', 'reconnected');

    expect(Date.now() - closed).toBeLessThan(500);
    expect(page.tickets).toHaveLength(2);
    vi.restoreAllMocks();
    await app.close();
  });

  it('starts again from the shortest delay once it has been connected', async () => {
    const app = await standIn();
    vi.spyOn(Math, 'random').mockReturnValue(0); // 500ms, 1s, 2s, ...
    let fetched = 0;
    const page = openPage({
      url: app.url,
      fetchTicket: async () => {
        if (++fetched <= 2) throw new Error('the API is down');
        return 'any';
      },
    });
    await page.hears('connected', 'reconnected');

    const closed = Date.now();
    app.sockets[0]!.close(1001);
    await vi.waitFor(() => expect(app.sockets).toHaveLength(2), {
      timeout: 5_000,
    });

    // Not the 2s that would follow the two earlier failures.
    expect(Date.now() - closed).toBeLessThan(1_500);
    vi.restoreAllMocks();
    await app.close();
  });

  it('closes its socket when stopped, and is silent from then on', async () => {
    const app = await standIn();
    const page = openPage({ url: app.url });
    await page.hears('connected');
    const ended = new Promise((resolve) =>
      app.sockets[0]!.once('close', resolve),
    );

    page.client.stop();
    await ended;
    await pause(1_500);

    expect(page.tickets).toHaveLength(1);
    expect(page.told).toEqual(['connected']);
    await app.close();
  });

  it('opens no socket when stopped while its ticket is being fetched', async () => {
    const app = await standIn();
    let deliver!: (ticket: string) => void;
    const page = openPage({
      url: app.url,
      fetchTicket: () => new Promise((resolve) => (deliver = resolve)),
    });

    page.client.stop();
    deliver('too-late');
    await pause(200);

    expect(app.sockets).toEqual([]);
    expect(page.told).toEqual([]);
    await app.close();
  });

  it('can be stopped while its socket is still connecting', async () => {
    const app = await standIn();
    const page = openPage({
      url: app.url,
      // Stops once the socket exists and before it can have opened.
      fetchTicket: async () => {
        setImmediate(() => page.client.stop());
        return 'any';
      },
    });
    await pause(1_500);

    expect(page.told).toEqual([]);
    await app.close();
  });
});

/**
 * Stands where the app would, to end a socket in ways a test cannot ask of the
 * app: answers every first message with `ready`.
 */
async function standIn() {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  const sockets: ServerSocket[] = [];
  server.on('connection', (socket) => {
    sockets.push(socket);
    socket.once('message', () => socket.send('{"type":"ready"}'));
  });
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `ws://127.0.0.1:${port}`,
    sockets,
    close() {
      for (const socket of server.clients) socket.terminate();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

describe('the browser client, when it cannot connect', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Starts a client whose ticket fetch always fails: when it tried, in ms. */
  async function attemptsOver(ms: number, random: number): Promise<number[]> {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    const attempts: number[] = [];
    const started = Date.now();
    const client = startRealtimeClient({
      url: 'ws://unused.test',
      fetchTicket: () => {
        attempts.push(Date.now() - started);
        return Promise.reject(new Error('the API is down'));
      },
      onUpdate: () => {},
      onReconnected: () => {},
      onConnectionChange: () => {},
    });
    await vi.advanceTimersByTimeAsync(ms);
    client.stop();
    return attempts;
  }

  const gaps = (times: number[]) =>
    times.slice(1).map((time, index) => time - times[index]!);

  it('stops retrying when stopped', async () => {
    let fetched = 0;
    const client = startRealtimeClient({
      url: 'ws://unused.test',
      fetchTicket: () => {
        fetched += 1;
        return Promise.reject(new Error('the API is down'));
      },
      onUpdate: () => {},
      onReconnected: () => {},
      onConnectionChange: () => {},
    });
    await vi.advanceTimersByTimeAsync(0);

    client.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(fetched).toBe(1);
  });

  it('retries with a delay that doubles up to 30 seconds', async () => {
    expect(gaps(await attemptsOver(125_000, 1))).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000,
    ]);
  });

  it('jitters each delay down to as little as half', async () => {
    expect(gaps(await attemptsOver(8_000, 0))).toEqual([
      500, 1_000, 2_000, 4_000,
    ]);
  });
});

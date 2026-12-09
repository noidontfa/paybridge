import type { LoggerService } from '@nestjs/common';
import { CLOSE_CODES, organizationRoom } from '@paybridge/realtime/contract';
import { WebSocket } from 'ws';
import {
  TEST_ORIGIN,
  startTestRealtime,
  type TestRealtime,
} from '../src/testing/harness.js';
import {
  connect,
  openSocket,
  receivedBy,
  sendTicket,
  type TestSocket,
} from './support/socket.js';

const logged: string[] = [];
const record = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};
const logger: LoggerService = {
  log: record,
  warn: record,
  error: record,
  debug: record,
  verbose: record,
  fatal: record,
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stillOpen = (tab: TestSocket) => tab.socket.readyState === WebSocket.OPEN;

/** Resolves with the close code, or `undefined` if the socket outlives `ms`. */
const closedWithin = (tab: TestSocket, ms: number) =>
  Promise.race([tab.closed, wait(ms).then(() => undefined)]);

describe('revocation', () => {
  let realtime: TestRealtime;

  beforeAll(async () => {
    realtime = await startTestRealtime({ logger });
  });
  afterAll(() => realtime.close());
  beforeEach(() => {
    logged.length = 0;
  });

  const consoleTab = (
    userId: string,
    organizationId = 'org-1',
    role?: string,
  ) =>
    connect(
      realtime,
      realtime.signer.consoleTicket({
        userId,
        organizationId,
        mode: 'TEST',
        ...(role ? { role } : {}),
      }),
    );

  it('closes every socket of the revoked User, and no one else', async () => {
    const first = await consoleTab('user-a');
    const second = await consoleTab('user-a', 'org-2');
    const other = await consoleTab('user-b');

    await realtime.publish({ type: 'revocation', userId: 'user-a' });

    expect(await first.closed).toBe(CLOSE_CODES.revoked);
    expect(await second.closed).toBe(CLOSE_CODES.revoked);
    expect(
      await receivedBy(realtime, other, organizationRoom('org-1', 'TEST')),
    ).toEqual([]);
    expect(stillOpen(other)).toBe(true);
    expect(logged).toEqual(
      expect.arrayContaining([expect.stringContaining('Revoked: User user-a')]),
    );
  });

  it('closes every Console socket of the revoked Organization, and not other Organizations', async () => {
    const one = await consoleTab('user-c', 'org-3');
    const two = await consoleTab('user-d', 'org-3');
    const elsewhere = await consoleTab('user-e', 'org-4');

    await realtime.publish({ type: 'revocation', organizationId: 'org-3' });

    expect(await one.closed).toBe(CLOSE_CODES.revoked);
    expect(await two.closed).toBe(CLOSE_CODES.revoked);
    await receivedBy(realtime, elsewhere, organizationRoom('org-4', 'TEST'));
    expect(stillOpen(elsewhere)).toBe(true);
    expect(logged).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Revoked: Organization org-3'),
      ]),
    );
  });

  it('leaves a Super Admin viewing the suspended Organization connected', async () => {
    const operator = await consoleTab('user-f', 'org-5');
    const superAdmin = await consoleTab('user-g', 'org-5', 'SUPER_ADMIN');

    await realtime.publish({ type: 'revocation', organizationId: 'org-5' });

    expect(await operator.closed).toBe(CLOSE_CODES.revoked);
    await receivedBy(realtime, superAdmin, organizationRoom('org-5', 'TEST'));
    expect(stillOpen(superAdmin)).toBe(true);
  });

  it('leaves the Customers of the Organization connected', async () => {
    const customer = await connect(
      realtime,
      realtime.signer.checkoutTicket({
        paymentId: 'pay-9',
        organizationId: 'org-6',
      }),
    );

    await realtime.publish({ type: 'revocation', organizationId: 'org-6' });
    await wait(100);

    expect(stillOpen(customer)).toBe(true);
  });

  it('does not disturb a socket that connects after the revocation', async () => {
    await realtime.publish({ type: 'revocation', userId: 'user-h' });
    // A ticket's issue time is in whole seconds: a later one is surely later.
    await wait(1_100);

    const tab = await consoleTab('user-h');

    expect(await closedWithin(tab, 150)).toBeUndefined();
  });

  it('closes a socket whose ticket was issued before the revocation, even when it is presented after', async () => {
    const ticket = realtime.signer.consoleTicket({
      userId: 'user-j',
      organizationId: 'org-1',
      mode: 'TEST',
    });
    const tab = await openSocket(realtime);

    await realtime.publish({ type: 'revocation', userId: 'user-j' });
    await wait(100);
    sendTicket(tab, ticket);

    expect(await closedWithin(tab, 2_000)).toBe(CLOSE_CODES.revoked);
    expect(tab.messages).toEqual([]);
  });

  it('reaches every instance', async () => {
    const second = await startTestRealtime({
      signer: realtime.signer,
      channel: realtime.channel,
    });
    try {
      const here = await consoleTab('user-i');
      const there = await connect(
        second,
        realtime.signer.consoleTicket({
          userId: 'user-i',
          organizationId: 'org-1',
          mode: 'TEST',
        }),
      );

      await realtime.publish({ type: 'revocation', userId: 'user-i' });

      expect(await here.closed).toBe(CLOSE_CODES.revoked);
      expect(await there.closed).toBe(CLOSE_CODES.revoked);
    } finally {
      await second.close();
    }
  });
});

describe('lifetime', () => {
  let realtime: TestRealtime;

  beforeAll(async () => {
    realtime = await startTestRealtime({
      logger,
      config: { socketLifetimeMs: 300 },
    });
  });
  afterAll(() => realtime.close());

  it('ends a socket with the "lifetime ended" code, and says so in the log', async () => {
    logged.length = 0;
    const tab = await connect(
      realtime,
      realtime.signer.consoleTicket({ organizationId: 'org-1', mode: 'TEST' }),
    );

    expect(await closedWithin(tab, 100)).toBeUndefined();
    expect(await tab.closed).toBe(CLOSE_CODES.lifetimeEnded);
    expect(logged).toEqual(
      expect.arrayContaining([expect.stringContaining('Lifetime ended')]),
    );
  });

  it('ends a Customer socket the same way', async () => {
    const tab = await connect(
      realtime,
      realtime.signer.checkoutTicket({ paymentId: 'pay-1' }),
    );

    expect(await tab.closed).toBe(CLOSE_CODES.lifetimeEnded);
  });
});

describe('heartbeat', () => {
  let realtime: TestRealtime;

  beforeAll(async () => {
    realtime = await startTestRealtime({
      config: { pingIntervalMs: 80 },
    });
  });
  afterAll(() => realtime.close());

  it('keeps a socket whose browser answers pings, which ws does by itself', async () => {
    const tab = await connect(
      realtime,
      realtime.signer.consoleTicket({ organizationId: 'org-1', mode: 'TEST' }),
    );
    let pings = 0;
    tab.socket.on('ping', () => (pings += 1));

    await wait(400);

    expect(pings).toBeGreaterThanOrEqual(3);
    expect(stillOpen(tab)).toBe(true);
  });

  it('terminates a socket that missed a pong', async () => {
    const socket = new WebSocket(realtime.url, {
      origin: TEST_ORIGIN,
      autoPong: false,
    });
    const closed = new Promise<number>((resolve) =>
      socket.on('close', (code) => resolve(code)),
    );
    socket.on('error', () => {});
    await new Promise((resolve) => socket.once('open', resolve));
    socket.send(
      JSON.stringify({
        type: 'auth',
        ticket: realtime.signer.consoleTicket({
          organizationId: 'org-1',
          mode: 'TEST',
        }),
      }),
    );

    // Terminated, not closed: no close frame, so the client sees 1006.
    expect(await Promise.race([closed, wait(2_000).then(() => 'open')])).toBe(
      1006,
    );
  });

  it('pings a socket that has not yet sent its ticket too', async () => {
    const socket = new WebSocket(realtime.url, {
      origin: TEST_ORIGIN,
      autoPong: false,
    });
    socket.on('error', () => {});
    const closed = new Promise<number>((resolve) =>
      socket.on('close', (code) => resolve(code)),
    );

    expect(await Promise.race([closed, wait(2_000).then(() => 'open')])).toBe(
      1006,
    );
  });
});

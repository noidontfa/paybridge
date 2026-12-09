import { connect as connectTcp, createServer, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { CLOSE_CODES, paymentRoom } from '@paybridge/realtime/contract';
import {
  startTestRealtime,
  startTestSigner,
  type TestRealtime,
  type TestSigner,
} from '../src/testing/harness.js';
import { connect, openSocket, sendTicket, update } from './support/socket.js';

const ticket = (signer: TestSigner) =>
  signer.checkoutTicket({ paymentId: 'pay-1' });

async function refusal(
  realtime: TestRealtime,
  ticket: string,
): Promise<number> {
  const tab = await openSocket(realtime);
  sendTicket(tab, ticket);
  return tab.closed;
}

async function health(realtime: TestRealtime) {
  const response = await fetch(realtime.healthUrl);
  const body = (await response.json()) as { checks: object };
  return { status: response.status, checks: body.checks };
}

describe('a rotated signing key', () => {
  let signer: TestSigner;
  let realtime: TestRealtime | undefined;

  beforeEach(async () => {
    signer = await startTestSigner();
  });
  afterEach(async () => {
    await realtime?.close();
    await signer.close();
  });

  it('is fetched when a ticket names it, once for all who wait', async () => {
    realtime = await startTestRealtime({ signer });
    expect(signer.requests).toBe(1);

    signer.rotate();
    await Promise.all([
      connect(realtime, ticket(signer)),
      connect(realtime, ticket(signer)),
      connect(realtime, ticket(signer)),
    ]);

    expect(signer.requests).toBe(2);
  });

  it('is not fetched again before the interval has passed', async () => {
    realtime = await startTestRealtime({
      signer,
      config: { jwksRefetchIntervalMs: 500 },
    });
    signer.rotate();
    await connect(realtime, ticket(signer));

    signer.rotate();
    const next = ticket(signer);
    expect(await refusal(realtime, next)).toBe(CLOSE_CODES.badSignature);
    expect(await refusal(realtime, next)).toBe(CLOSE_CODES.badSignature);
    expect(signer.requests).toBe(2);

    await new Promise((resolve) => setTimeout(resolve, 600));
    await connect(realtime, next);
    expect(signer.requests).toBe(3);
  });

  it('keeps the known keys while the API is down', async () => {
    realtime = await startTestRealtime({ signer });
    const known = ticket(signer);
    signer.available = false;
    signer.rotate();

    expect(await refusal(realtime, ticket(signer))).toBe(
      CLOSE_CODES.badSignature,
    );
    // The failed refetch dropped nothing.
    await connect(realtime, known);
    expect((await health(realtime)).status).toBe(200);
    expect(signer.requests).toBe(2);
  });
});

/** Redis behind a door the test can shut, to take it away from one app. */
async function startRedisDoor() {
  const target = new URL(process.env.REDIS_URL || 'redis://localhost:6379');
  const open = new Set<Socket>();
  let shut = false;
  const server = createServer((client) => {
    if (shut) {
      client.destroy();
      return;
    }
    const upstream = connectTcp(Number(target.port || 6379), target.hostname);
    for (const socket of [client, upstream]) {
      open.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => {
        open.delete(socket);
        client.destroy();
        upstream.destroy();
      });
    }
    client.pipe(upstream).pipe(client);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = new URL(target);
  url.hostname = '127.0.0.1';
  url.port = String((server.address() as AddressInfo).port);
  return {
    url: url.href,
    shut() {
      shut = true;
      for (const socket of open) socket.destroy();
    },
    reopen() {
      shut = false;
    },
    close() {
      this.shut();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

describe('the health endpoint', () => {
  it('reports ready once Redis is subscribed and the JWKS is loaded', async () => {
    const realtime = await startTestRealtime();

    expect(await health(realtime)).toEqual({
      status: 200,
      checks: { redis: 'up', jwks: 'loaded' },
    });
    await realtime.close();
  });

  it('is not ready without the JWKS, and becomes ready when the API answers', async () => {
    const signer = await startTestSigner();
    signer.available = false;
    const realtime = await startTestRealtime({
      signer,
      config: { jwksRetryMs: 50 },
      waitUntilReady: false,
    });

    await vi.waitFor(async () =>
      expect(await health(realtime)).toEqual({
        status: 503,
        checks: { redis: 'up', jwks: 'missing' },
      }),
    );
    signer.available = true;
    await vi.waitFor(async () =>
      expect((await health(realtime)).status).toBe(200),
    );
    await realtime.close();
    await signer.close();
  });

  it('follows the Redis subscription as it is lost and restored', async () => {
    const door = await startRedisDoor();
    const realtime = await startTestRealtime({
      config: { redisUrl: door.url },
    });
    const tab = await connect(realtime, ticket(realtime.signer));
    // Publishes go round the door.
    const publisher = await startTestRealtime({
      signer: realtime.signer,
      channel: realtime.channel,
    });

    door.shut();
    await vi.waitFor(async () =>
      expect(await health(realtime)).toEqual({
        status: 503,
        checks: { redis: 'down', jwks: 'loaded' },
      }),
    );
    // A ticket that cannot be claimed opens nothing, and may be tried again.
    expect(await refusal(realtime, ticket(realtime.signer))).toBe(1011);

    door.reopen();
    await vi.waitFor(
      async () => expect((await health(realtime)).status).toBe(200),
      { timeout: 10_000 },
    );
    await publisher.publish(update(paymentRoom('pay-1'), 'pay-1'));
    expect(await tab.next()).toMatchObject({ id: 'pay-1' });

    await publisher.close();
    await realtime.close();
    await door.close();
  });
});

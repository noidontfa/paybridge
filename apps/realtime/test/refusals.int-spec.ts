import type { LoggerService } from '@nestjs/common';
import { CLOSE_CODES, paymentRoom } from '@paybridge/realtime/contract';
import {
  startTestRealtime,
  startTestSigner,
  ticketClaims,
  type TestRealtime,
} from '../src/testing/harness.js';
import {
  connect,
  openSocket,
  sendTicket,
  update,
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

describe('refused connections', () => {
  let realtime: TestRealtime;

  beforeAll(async () => {
    realtime = await startTestRealtime({ logger });
  });
  afterAll(() => realtime.close());
  beforeEach(() => {
    logged.length = 0;
  });

  const claims = (override: object = {}) => ({
    ...ticketClaims(),
    payment: 'pay-1',
    org: 'org-1',
    mode: 'TEST',
    ...override,
  });

  async function refusal(ticket: string): Promise<number> {
    const tab = await openSocket(realtime);
    sendTicket(tab, ticket);
    return tab.closed;
  }

  function expectRefusalLogged(reason: string): void {
    expect(logged).toEqual([
      expect.stringContaining(`Connection refused: ${reason}`),
    ]);
  }

  /** Nothing is logged that would let a reader of the logs connect. */
  function expectNotLogged(ticket: string): void {
    for (const part of ticket.split('.')) {
      expect(logged.join('\n')).not.toContain(part.slice(0, 16));
    }
  }

  it.each([['http://evil.test'], [undefined]])(
    'closes a socket from origin %s without reading its ticket',
    async (origin) => {
      const tab = await openSocket(realtime, origin ?? '');
      const ticket = realtime.signer.sign(claims());
      sendTicket(tab, ticket);

      expect(await tab.closed).toBe(CLOSE_CODES.originRefused);
      expect(tab.messages).toEqual([]);
      expectRefusalLogged('origin not allowed');
      // The ticket was not used up.
      logged.length = 0;
      await connect(realtime, ticket);
    },
  );

  it('closes a socket that sends nothing within 5 seconds', async () => {
    const opened = performance.now();
    const tab = await openSocket(realtime);

    expect(await tab.closed).toBe(CLOSE_CODES.authTimeout);
    expect(performance.now() - opened).toBeGreaterThan(4_500);
    expect(performance.now() - opened).toBeLessThan(6_000);
    expectRefusalLogged('no auth message in time');
  });

  it.each([
    ['text that is not JSON', 'eyJub3QtanNvbi1idXQtc2VjcmV0'],
    ['another message', JSON.stringify({ type: 'subscribe', ticket: 'x' })],
    ['no ticket', JSON.stringify({ type: 'auth' })],
    ['null', 'null'],
  ])('closes a socket whose first message is %s', async (_name, message) => {
    const tab = await openSocket(realtime);
    tab.socket.send(message);

    expect(await tab.closed).toBe(CLOSE_CODES.invalidAuthMessage);
    expectRefusalLogged('not an auth message');
    expect(logged.join()).not.toContain('eyJub3QtanNvbi');
  });

  it('refuses a ticket signed by a key that is not published', async () => {
    const stranger = await startTestSigner();
    const ticket = stranger.sign(claims());
    await stranger.close();

    expect(await refusal(ticket)).toBe(CLOSE_CODES.badSignature);
    expectRefusalLogged('bad signature');
    expectNotLogged(ticket);
  });

  it('refuses a ticket whose claims were changed after signing', async () => {
    const [header, , signature] = realtime.signer.sign(claims()).split('.');
    const forged = Buffer.from(
      JSON.stringify(claims({ payment: 'pay-2' })),
    ).toString('base64url');

    expect(await refusal(`${header}.${forged}.${signature}`)).toBe(
      CLOSE_CODES.badSignature,
    );
  });

  it.each([
    ['is not a JWT', 'not-a-ticket'],
    ['has no readable header', 'a.b.c'],
  ])('refuses a ticket that %s', async (_name, ticket) => {
    expect(await refusal(ticket)).toBe(CLOSE_CODES.badSignature);
  });

  it.each([
    ['names no room', { payment: undefined }],
    ['has no jti', { jti: undefined }],
    ['has another issuer', { iss: 'someone-else' }],
    ['has no Mode', { mode: undefined }],
  ])('refuses a signed ticket that %s', async (_name, override) => {
    expect(await refusal(realtime.signer.sign(claims(override)))).toBe(
      CLOSE_CODES.badSignature,
    );
  });

  it.each([
    ['a login token', 'api'],
    ['a token with no audience', undefined],
  ])('refuses %s', async (_name, aud) => {
    const token = realtime.signer.sign(claims({ aud }));

    expect(await refusal(token)).toBe(CLOSE_CODES.wrongAudience);
    expectRefusalLogged('wrong audience');
    expectNotLogged(token);
  });

  it('refuses an expired ticket', async () => {
    const ticket = realtime.signer.sign(
      claims({ exp: Math.floor(Date.now() / 1000) - 1 }),
    );

    expect(await refusal(ticket)).toBe(CLOSE_CODES.ticketExpired);
    expectRefusalLogged('ticket expired');
    expectNotLogged(ticket);
  });

  it('opens one connection per ticket, on whichever instance', async () => {
    const second = await startTestRealtime({
      signer: realtime.signer,
      channel: realtime.channel,
      logger,
    });
    const ticket = realtime.signer.sign(claims());
    const first = await connect(realtime, ticket);
    logged.length = 0;

    expect(await refusal(ticket)).toBe(CLOSE_CODES.ticketReused);
    expectRefusalLogged('ticket already used');
    expectNotLogged(ticket);
    const elsewhere: TestSocket = await openSocket(second);
    sendTicket(elsewhere, ticket);
    expect(await elsewhere.closed).toBe(CLOSE_CODES.ticketReused);

    // The connection the ticket did open is left alone.
    await realtime.publish(update(paymentRoom('pay-1'), 'pay-1'));
    expect(await first.next()).toMatchObject({ id: 'pay-1' });
    await second.close();
  });

  it('closes a socket that sends more than a ticket could need', async () => {
    const tab = await openSocket(realtime);
    tab.socket.send('x'.repeat(64 * 1024));

    expect(await tab.closed).toBe(1009);
  });
});

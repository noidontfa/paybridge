import { organizationRoom, paymentRoom } from '@paybridge/realtime/contract';
import { Redis } from 'ioredis';
import {
  startTestRealtime,
  type TestRealtime,
} from '../src/testing/harness.js';
import { connect, receivedBy, sendTicket, update } from './support/socket.js';

describe('delivery', () => {
  let realtime: TestRealtime;

  beforeAll(async () => {
    realtime = await startTestRealtime();
  });
  afterAll(() => realtime.close());

  it('delivers an update about their Payment to a Customer, as kind and id only', async () => {
    const tab = await connect(
      realtime,
      realtime.signer.checkoutTicket({ paymentId: 'pay-1' }),
    );

    await realtime.publish({
      type: 'update',
      room: paymentRoom('pay-1'),
      kind: 'payment.changed',
      id: 'pay-1',
    });

    expect(await tab.next()).toEqual({
      type: 'update',
      kind: 'payment.changed',
      id: 'pay-1',
    });
  });

  it('gives a User the updates of their own Organization and Mode only', async () => {
    const ownRoom = organizationRoom('org-1', 'TEST');
    const tab = await connect(
      realtime,
      realtime.signer.consoleTicket({ organizationId: 'org-1', mode: 'TEST' }),
    );

    await realtime.publish(
      update(organizationRoom('org-1', 'LIVE'), 'live'),
      update(organizationRoom('org-2', 'TEST'), 'other-organization'),
      update(paymentRoom('pay-1'), 'a-payment-room'),
      update(ownRoom, 'own'),
    );

    expect(await receivedBy(realtime, tab, ownRoom)).toEqual(['own']);
  });

  it('gives a Customer the updates of their own Payment only', async () => {
    const ownRoom = paymentRoom('pay-2');
    const tab = await connect(
      realtime,
      realtime.signer.checkoutTicket({
        paymentId: 'pay-2',
        organizationId: 'org-1',
        mode: 'TEST',
      }),
    );

    await realtime.publish(
      update(paymentRoom('pay-3'), 'other-payment'),
      // The Organization+Mode room of the same Payment's Organization.
      update(organizationRoom('org-1', 'TEST'), 'organization'),
      update(ownRoom, 'own'),
    );

    expect(await receivedBy(realtime, tab, ownRoom)).toEqual(['own']);
  });

  it('keeps delivering after an unreadable message and one it does not act on', async () => {
    const ownRoom = paymentRoom('pay-4');
    const tab = await connect(
      realtime,
      realtime.signer.checkoutTicket({ paymentId: 'pay-4' }),
    );
    const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
    await redis.publish(realtime.channel, 'not json');
    await redis.publish(realtime.channel, 'null');
    redis.disconnect();
    await realtime.publish({ type: 'revocation', organizationId: 'org-1' });

    expect(await receivedBy(realtime, tab, ownRoom)).toEqual([]);
  });

  it('stays in its room whatever the client sends afterwards', async () => {
    const ownRoom = paymentRoom('pay-5');
    const tab = await connect(
      realtime,
      realtime.signer.checkoutTicket({ paymentId: 'pay-5' }),
    );

    sendTicket(tab, realtime.signer.checkoutTicket({ paymentId: 'pay-6' }));
    // A pong shows the app has read past the second message.
    await new Promise((resolve) => {
      tab.socket.once('pong', resolve);
      tab.socket.ping();
    });
    await realtime.publish(update(paymentRoom('pay-6'), 'second-ticket'));

    expect(await receivedBy(realtime, tab, ownRoom)).toEqual([]);
  });

  it('delivers on every instance to its own sockets', async () => {
    const second = await startTestRealtime({
      signer: realtime.signer,
      channel: realtime.channel,
    });
    const room = organizationRoom('org-3', 'LIVE');
    const ticket = () =>
      realtime.signer.consoleTicket({ organizationId: 'org-3', mode: 'LIVE' });
    const onFirst = await connect(realtime, ticket());
    const onSecond = await connect(second, ticket());

    await realtime.publish(update(room, 'pay-7'));

    const expected = { type: 'update', kind: 'payment.changed', id: 'pay-7' };
    expect(await onFirst.next()).toEqual(expected);
    expect(await onSecond.next()).toEqual(expected);
    await second.close();
    expect(await onSecond.closed).toBe(1001);
  });
});

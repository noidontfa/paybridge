import { organizationRoom, paymentRoom } from '@paybridge/realtime/contract';
import {
  startTestRealtime,
  type TestRealtime,
} from '../src/testing/harness.js';
import { connect, update } from './support/socket.js';

describe('the Permission filter', () => {
  let realtime: TestRealtime;

  beforeAll(async () => {
    realtime = await startTestRealtime();
  });
  afterAll(() => realtime.close());

  it('delivers an update that needs a Permission only to sockets whose ticket holds it', async () => {
    const room = organizationRoom('org-filter', 'TEST');
    const ticket = (permissions: string[]) =>
      realtime.signer.consoleTicket({
        organizationId: 'org-filter',
        mode: 'TEST',
        permissions,
      });
    const holder = await connect(realtime, ticket(['payments:view']));
    const other = await connect(realtime, ticket(['webhook-deliveries:view']));
    const none = await connect(realtime, ticket([]));

    await realtime.publish(
      update(room, 'needs-payments-view'),
      // No Permission required: every socket of the room.
      { ...update(room, 'for-everyone'), permission: undefined },
    );

    expect(await holder.next()).toMatchObject({ id: 'needs-payments-view' });
    expect(await holder.next()).toMatchObject({ id: 'for-everyone' });
    // The channel keeps its order: the second message arriving first means
    // the first was skipped.
    expect(await other.next()).toMatchObject({ id: 'for-everyone' });
    expect(await none.next()).toMatchObject({ id: 'for-everyone' });
  });

  it('gives a Customer no update that needs a Permission', async () => {
    const room = paymentRoom('pay-filter');
    const tab = await connect(
      realtime,
      realtime.signer.checkoutTicket({ paymentId: 'pay-filter' }),
    );
    await realtime.publish(
      { ...update(room, 'permissioned'), permission: 'payments:view' },
      {
        ...update(room, 'open'),
        permission: undefined,
      },
    );
    expect(await tab.next()).toMatchObject({ id: 'open' });
  });
});

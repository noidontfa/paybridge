// A browser tab, as far as a test needs one: what arrived and how it ended.
import type {
  RealtimeUpdate,
  RealtimeUpdateMessage,
  ServerMessage,
} from '@paybridge/realtime/contract';
import { WebSocket } from 'ws';
import { TEST_ORIGIN, type TestRealtime } from '../../src/testing/harness.js';

export interface TestSocket {
  readonly socket: WebSocket;
  /** Every message received, parsed. */
  readonly messages: ServerMessage[];
  /** The close code, once the app or the test has closed the socket. */
  readonly closed: Promise<number>;
  /** The next message not yet taken. */
  next(): Promise<ServerMessage>;
}

export async function openSocket(
  realtime: TestRealtime,
  origin: string | undefined = TEST_ORIGIN,
): Promise<TestSocket> {
  const socket = new WebSocket(realtime.url, { origin });
  const messages: ServerMessage[] = [];
  const waiting: (() => void)[] = [];
  let taken = 0;
  socket.on('message', (data) => {
    messages.push(JSON.parse((data as Buffer).toString()) as ServerMessage);
    waiting.shift()?.();
  });
  const closed = new Promise<number>((resolve) => {
    socket.on('close', (code) => resolve(code));
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  return {
    socket,
    messages,
    closed,
    async next() {
      if (taken === messages.length) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error('No message arrived')),
            5_000,
          );
          waiting.push(() => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
      return messages[taken++]!;
    },
  };
}

export function sendTicket(tab: TestSocket, ticket: string): void {
  tab.socket.send(JSON.stringify({ type: 'auth', ticket }));
}

/** Opens a socket and joins it with this ticket. */
export async function connect(
  realtime: TestRealtime,
  ticket: string,
): Promise<TestSocket> {
  const tab = await openSocket(realtime);
  sendTicket(tab, ticket);
  expect(await tab.next()).toEqual({ type: 'ready' });
  return tab;
}

export function update(room: string, id: string): RealtimeUpdateMessage {
  return {
    type: 'update',
    room,
    kind: 'payment.changed',
    id,
    // As the API publishes them: a Payment room has no Permission to hold.
    permission: room.startsWith('payment:') ? undefined : 'payments:view',
  };
}

/**
 * The ids a socket has received once the update to its own room that is
 * published last has arrived: the channel keeps its order, so anything
 * published before it has arrived too if it ever will.
 */
export async function receivedBy(
  realtime: TestRealtime,
  tab: TestSocket,
  ownRoom: string,
): Promise<string[]> {
  const last = `last-${Math.random()}`;
  await realtime.publish(update(ownRoom, last));
  const ids: string[] = [];
  for (;;) {
    const message = (await tab.next()) as ServerMessage & RealtimeUpdate;
    if (message.id === last) return ids;
    ids.push(message.id);
  }
}

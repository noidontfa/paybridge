import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import type {
  RealtimeChannelMessage,
  RealtimeUpdateMessage,
} from '@paybridge/realtime/contract';

const WAIT_MS = 5_000;

/**
 * What the API published on this run's realtime channel, in the order it
 * arrived. Subscribe before acting. Other files' background jobs publish here
 * too, so assert on messages carrying your own ids.
 */
export async function subscribeToRealtime() {
  const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  const messages: RealtimeChannelMessage[] = [];
  redis.on('message', (_channel: string, raw: string) => {
    messages.push(JSON.parse(raw) as RealtimeChannelMessage);
  });
  await redis.subscribe(process.env.REALTIME_CHANNEL!);

  const publisher = new Redis(
    process.env.REDIS_URL ?? 'redis://localhost:6379',
  );

  type Key = { userId: string } | { organizationId: string };
  const revocationsOf = (key: Key) =>
    messages.filter(
      (m) =>
        m.type === 'revocation' &&
        ('userId' in key
          ? 'userId' in m && m.userId === key.userId
          : 'organizationId' in m && m.organizationId === key.organizationId),
    );

  const updatesAbout = (id: string) =>
    messages.filter(
      (m): m is RealtimeUpdateMessage => m.type === 'update' && m.id === id,
    );

  return {
    /**
     * The updates about `id` since the last `clear`, once at least `count`
     * have arrived (or the wait ran out).
     */
    async about(id: string, count: number) {
      const deadline = Date.now() + WAIT_MS;
      while (updatesAbout(id).length < count && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 10));
      }
      return updatesAbout(id);
    },
    /** What has arrived about `id` so far, without waiting. */
    soFar: updatesAbout,
    /** The revocations of a User or an Organization, once `count` arrived. */
    async revocationsOf(key: Key, count: number) {
      const deadline = Date.now() + WAIT_MS;
      while (revocationsOf(key).length < count && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 10));
      }
      return revocationsOf(key);
    },
    /**
     * What has arrived about the User or Organization once everything
     * published before now has: a message cannot overtake a sentinel sent
     * after it.
     */
    async settledRevocationsOf(key: Key) {
      const sentinel = randomUUID();
      await publisher.publish(
        process.env.REALTIME_CHANNEL!,
        JSON.stringify({ type: 'revocation', userId: sentinel }),
      );
      await this.revocationsOf({ userId: sentinel }, 1);
      return revocationsOf(key);
    },
    clear: () => void messages.splice(0),
    close: () => {
      redis.disconnect();
      publisher.disconnect();
    },
  };
}

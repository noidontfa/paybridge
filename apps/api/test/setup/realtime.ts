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
    clear: () => void messages.splice(0),
    close: () => redis.disconnect(),
  };
}

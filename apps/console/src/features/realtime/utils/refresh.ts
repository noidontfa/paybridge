import { hashKey, type QueryClient, type QueryKey } from '@tanstack/react-query';

/**
 * Reads queries again for Realtime Updates. Updates that arrive while a key is
 * being read share one more read after it, so a burst neither piles up requests
 * nor keeps cancelling the one in flight until none ever finishes.
 */
export function createRefresher(client: QueryClient): (queryKey: QueryKey) => void {
  /** Keys being read: whether another update arrived meanwhile. */
  const reading = new Map<string, boolean>();

  async function read(queryKey: QueryKey, hash: string) {
    do {
      reading.set(hash, false);
      await client.invalidateQueries({ queryKey });
    } while (reading.get(hash));
    reading.delete(hash);
  }

  return (queryKey) => {
    const hash = hashKey(queryKey);
    if (reading.has(hash)) reading.set(hash, true);
    else void read(queryKey, hash);
  };
}

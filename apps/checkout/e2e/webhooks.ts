import { createHmac } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect } from '@playwright/test';

// An Organization's server, as far as these tests need one: it records the
// Webhooks posted to it and answers 200.

export interface Received {
  readonly path: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

export interface WebhookReceiver {
  /** `http://localhost:<port>` */
  readonly origin: string;
  /** The `payment.succeeded` delivery for the Payment, waiting for it to arrive. */
  succeededEvent(paymentId: string): Promise<Received>;
  clear(): void;
  close(): Promise<void>;
}

/**
 * Listens on `port` (0: any free one). With `pages`, the same server is also
 * the Organization's website: whatever is not a POST goes to it.
 */
export async function startWebhookReceiver(
  port: number,
  pages?: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<WebhookReceiver> {
  let received: Received[] = [];
  const server = createServer((req, res) => {
    if (pages && req.method !== 'POST') {
      pages(req, res);
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
      res.end('ok');
    });
  });
  // Both IPv4 and IPv6 `localhost`, whichever the API resolves.
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, resolve);
  });
  return {
    origin: `http://localhost:${(server.address() as AddressInfo).port}`,
    async succeededEvent(paymentId) {
      const find = () =>
        received.find((r) => r.body.includes(paymentId) && r.body.includes('"payment.succeeded"'));
      await expect.poll(() => find() !== undefined, { timeout: 30_000 }).toBe(true);
      return find()!;
    },
    clear() {
      received = [];
    },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/** A receiver's signature check, written from the documented scheme. */
export function verifies(secret: string, header: string, body: string): boolean {
  const parts = header.split(',');
  const t = parts.find((p) => p.startsWith('t='))?.slice(2);
  const expected = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return parts.some((p) => p === `v1=${expected}`);
}

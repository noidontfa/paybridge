import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { loadConfig } from './config.js';
import { createShopServer } from './server.js';
import { createWebhookInbox } from './webhook-inbox.js';

// The shop's HTTP routes, with the Webhook inbox real and PayBridge's Payment
// read stubbed.

const PAYMENT = '6f1c2a52-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-01T10:00:00Z');

let server: Server;
let base: string;

beforeEach(async () => {
  const config = loadConfig({});
  server = createShopServer({
    config,
    inbox: createWebhookInbox({ secret: config.webhookSecret, now: () => NOW }),
    readPayment: (id) => Promise.resolve({ id, status: 'PENDING', amount: '1000', currency: 'VND' }),
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('the result the page polls', () => {
  it('lists refused deliveries apart from the Payment, with only when and why', async () => {
    const forged = JSON.stringify({ id: 'evt_x', type: 'payment.succeeded', mode: 'test', data: { paymentId: PAYMENT } });
    const delivery = await fetch(`${base}/webhooks`, {
      method: 'POST',
      headers: { 'paybridge-signature': 't=1,v1=00' },
      body: forged,
    });
    expect(delivery.status).toBe(400);

    const result = (await (await fetch(`${base}/api/result?paymentId=${PAYMENT}`)).json()) as Record<string, unknown>;
    expect(result.webhooks).toEqual([]);
    expect(result.unlock).toBeNull();
    expect(result.refused).toEqual([
      { receivedAt: NOW.toISOString(), reason: 'timestamp outside the five-minute tolerance' },
    ]);
  });
});

describe('the result page', () => {
  it('has a place for refused deliveries', async () => {
    const html = await (await fetch(`${base}/result?paymentId=${PAYMENT}`)).text();
    expect(html).toContain('Refused deliveries');
    expect(html).toContain('id="refused"');
  });
});

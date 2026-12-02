import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { ShopConfig } from './config.js';
import { noPaymentPage, resultPage, shopPage } from './pages.js';
import type { PaymentView } from './payments-api.js';
import type { WebhookInbox } from './webhook-inbox.js';

// The shop's routes, on plain node:http:
//   GET  /                         the shop page (the snippet)
//   POST /webhooks                 PayBridge's Webhook deliveries
//   GET  /result?paymentId=…       the result page
//   GET  /api/result?paymentId=…   what the result page polls

export interface ShopDeps {
  readonly config: ShopConfig;
  readonly inbox: WebhookInbox;
  readonly readPayment: (paymentId: string) => Promise<PaymentView | null>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createShopServer(deps: ShopDeps): Server {
  /** The Payment named in the query, read from PayBridge, or null. */
  async function paymentOf(url: URL): Promise<PaymentView | null> {
    const id = url.searchParams.get('paymentId') ?? '';
    return UUID.test(id) ? deps.readPayment(id) : null;
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', deps.config.shopUrl);
    const key = `${req.method} ${url.pathname}`;
    if (key === 'GET /') return send(res, 200, 'text/html', shopPage(deps.config));
    if (key === 'POST /webhooks') {
      // Verify over the raw bytes, before any JSON parsing.
      const body = await readBody(req);
      const header = req.headers['paybridge-signature'];
      const { status } = deps.inbox.receive(typeof header === 'string' ? header : undefined, body);
      return send(res, status, 'text/plain', status === 200 ? 'ok' : 'refused');
    }
    if (key === 'GET /result') {
      const payment = await paymentOf(url);
      return payment
        ? send(res, 200, 'text/html', resultPage(payment.id))
        : send(res, 404, 'text/html', noPaymentPage());
    }
    if (key === 'GET /api/result') {
      const payment = await paymentOf(url);
      if (!payment) return send(res, 404, 'application/json', JSON.stringify({ error: 'No such Payment' }));
      const { webhooks, unlock } = deps.inbox.forPayment(payment.id);
      // Refused deliveries belong to no Payment: nothing in them is trusted,
      // not even the Payment id they name.
      const refused = deps.inbox.refused();
      return send(res, 200, 'application/json', JSON.stringify({ payment, webhooks, unlock, refused }));
    }
    send(res, 404, 'text/plain', 'Not found');
  }

  return createServer((req, res) => {
    route(req, res).catch((error: unknown) => {
      console.error(error);
      if (!res.headersSent) send(res, 502, 'text/plain', 'Could not reach PayBridge');
    });
  });
}

function send(res: ServerResponse, status: number, type: string, body: string): void {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

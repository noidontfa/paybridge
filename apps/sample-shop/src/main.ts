import { loadConfig } from './config.js';
import { readPayment } from './payments-api.js';
import { createShopServer } from './server.js';
import { createWebhookInbox } from './webhook-inbox.js';

// Starts the sample shop. Configuration: see .env.example and src/config.ts.

const config = loadConfig(process.env);
const inbox = createWebhookInbox({ secret: config.webhookSecret, now: () => new Date() });
const server = createShopServer({
  config,
  inbox,
  readPayment: (id) => readPayment(config, id),
});

server.listen(config.port, () => {
  console.log(`Sample shop on ${config.shopUrl} (PayBridge API ${config.apiUrl}, checkout ${config.checkoutUrl})`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

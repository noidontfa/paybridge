// The shop's configuration, from environment variables (see .env.example).
// Each defaults to what `pnpm db:seed` creates, so the shop works right after
// seeding. The seed values are copied from apps/api/seed/seed.ts rather than
// imported, so this sample depends on nothing but Node: keep them in step.
const SEED_DEFAULTS = {
  publishableKey: 'pb_pk_test_seed_default_000000000000000000000000',
  /** The seed's "primary-home" Pricing Table. */
  pricingTableId: '31142474-1993-5a44-ac59-6c06c08250ea',
  apiKey: 'pb_test_seed_default_000000000000000000000000',
  /** Signing secret of SEED_SHOP_WEBHOOK_ENDPOINT (http://localhost:5175/webhooks). */
  webhookSecret: 'whsec_pb_seed_shop_00000000000000000000000000000',
} as const;

export interface ShopConfig {
  readonly port: number;
  /** How browsers reach this shop; the success and cancel URLs are built on it. */
  readonly shopUrl: string;
  /** The PayBridge API, for reading Payments with the API Key (server side only). */
  readonly apiUrl: string;
  /** The PayBridge checkout app, which serves the snippet's script. */
  readonly checkoutUrl: string;
  readonly publishableKey: string;
  readonly pricingTableId: string;
  /** Secret: never sent to the browser. */
  readonly apiKey: string;
  /** The Webhook Endpoint's signing secret. Secret too. */
  readonly webhookSecret: string;
}

export function loadConfig(env: Record<string, string | undefined>): ShopConfig {
  const port = Number(env.PORT || 5175);
  const config: ShopConfig = {
    port,
    shopUrl: `http://localhost:${port}`,
    apiUrl: env.PAYBRIDGE_API_URL || 'http://localhost:9999',
    checkoutUrl: env.CHECKOUT_URL || 'http://localhost:3200',
    publishableKey: env.PUBLISHABLE_KEY || SEED_DEFAULTS.publishableKey,
    pricingTableId: env.PRICING_TABLE_ID || SEED_DEFAULTS.pricingTableId,
    apiKey: env.API_KEY || SEED_DEFAULTS.apiKey,
    webhookSecret: env.WEBHOOK_SECRET || SEED_DEFAULTS.webhookSecret,
  };
  // A sample is not a shop: it keeps everything in memory and has no real
  // sign-in, so it must never take real money.
  if (config.apiKey.startsWith('pb_live_') || config.publishableKey.startsWith('pb_pk_live_')) {
    throw new Error('The sample shop runs in Test Mode only: use Test keys (pb_test_…, pb_pk_test_…).');
  }
  return config;
}

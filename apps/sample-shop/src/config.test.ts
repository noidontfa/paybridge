import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('defaults to the seed, on http://localhost:5175', () => {
    expect(loadConfig({})).toEqual({
      port: 5175,
      shopUrl: 'http://localhost:5175',
      apiUrl: 'http://localhost:9999',
      checkoutUrl: 'http://localhost:3200',
      publishableKey: 'pb_pk_test_seed_default_000000000000000000000000',
      pricingTableId: '31142474-1993-5a44-ac59-6c06c08250ea',
      apiKey: 'pb_test_seed_default_000000000000000000000000',
      webhookSecret: 'whsec_pb_seed_shop_00000000000000000000000000000',
    });
  });

  it('reads each value from the environment', () => {
    const config = loadConfig({
      PORT: '6000',
      PAYBRIDGE_API_URL: 'http://localhost:9290',
      CHECKOUT_URL: 'http://localhost:3290',
      PUBLISHABLE_KEY: 'pb_pk_test_other',
      PRICING_TABLE_ID: 'table-1',
      API_KEY: 'pb_test_other',
      WEBHOOK_SECRET: 'whsec_pb_other',
    });
    expect(config).toMatchObject({
      port: 6000,
      shopUrl: 'http://localhost:6000',
      apiUrl: 'http://localhost:9290',
      checkoutUrl: 'http://localhost:3290',
      publishableKey: 'pb_pk_test_other',
      pricingTableId: 'table-1',
      apiKey: 'pb_test_other',
      webhookSecret: 'whsec_pb_other',
    });
  });

  it('refuses a Live API Key', () => {
    expect(() => loadConfig({ API_KEY: 'pb_live_abc' })).toThrow(/Test Mode only/);
  });

  it('refuses a Live Publishable Key', () => {
    expect(() => loadConfig({ PUBLISHABLE_KEY: 'pb_pk_live_abc' })).toThrow(/Test Mode only/);
  });
});

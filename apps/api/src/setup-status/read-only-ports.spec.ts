import * as checkout from '../checkout/port/index.js';
import * as webhooks from '../webhooks/port/index.js';

// The checkout and webhooks ports say they only let another module read. What
// they export must not hand it a use case that can write.

/** Every exported class but the module itself, with what can be called on it. */
const surfaceOf = (port: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(port)
      .filter(([name]) => !name.endsWith('Module'))
      .map(([name, value]) => [
        name,
        Object.getOwnPropertyNames((value as { prototype: object }).prototype)
          .filter((member) => member !== 'constructor')
          .sort(),
      ]),
  );

describe('read-only module ports', () => {
  it('checkout lists Pricing Plans and Pricing Tables and shows one', () => {
    expect(surfaceOf(checkout)).toEqual({
      ListPricingPlans: ['execute'],
      ListPricingTables: ['execute'],
      // `inOtherMode` is its private helper, a read.
      ShowPricingTable: ['execute', 'inOtherMode'],
    });
  });

  it('webhooks lists Webhook Endpoints', () => {
    expect(surfaceOf(webhooks)).toEqual({ ListWebhookEndpoints: ['execute'] });
  });
});

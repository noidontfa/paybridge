import { unavailableMessage } from './unavailable.js';

// What the snippet writes to the browser console when nothing can be sold.

describe('the unavailable message', () => {
  it('names the reason', () => {
    expect(unavailableMessage('PRICING_TABLE_NOT_FOUND')).toBe(
      '[PayBridge] Payment is not available right now. Reason: PRICING_TABLE_NOT_FOUND',
    );
  });

  it('names a Mode mismatch between the Publishable Key and the Pricing Table', () => {
    const message = unavailableMessage('PRICING_TABLE_MODE_MISMATCH');
    expect(message).toContain('Reason: PRICING_TABLE_MODE_MISMATCH');
    expect(message).toContain(
      'The Publishable Key and the Pricing Table are in different Modes (Test and Live).',
    );
  });
});

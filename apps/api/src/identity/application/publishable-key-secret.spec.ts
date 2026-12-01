import {
  generatePublishableKey,
  looksLikePublishableKey,
} from './publishable-key-secret.js';

// ADR 0011: a Publishable Key shows its Mode in its prefix; keys made before
// Modes existed (`pb_pk_…`) still look like Publishable Keys.

describe('Publishable Key secrets', () => {
  it('a Test key starts with pb_pk_test_', () => {
    expect(generatePublishableKey('TEST')).toMatch(
      /^pb_pk_test_[A-Za-z0-9_-]{32}$/,
    );
  });

  it('a Live key starts with pb_pk_live_', () => {
    expect(generatePublishableKey('LIVE')).toMatch(
      /^pb_pk_live_[A-Za-z0-9_-]{32}$/,
    );
  });

  it.each(['pb_pk_test_abc', 'pb_pk_live_abc', 'pb_pk_legacyabc'])(
    'recognises %s',
    (value) => {
      expect(looksLikePublishableKey(value)).toBe(true);
    },
  );

  it('does not recognise an API Key', () => {
    expect(looksLikePublishableKey('pb_live_abc')).toBe(false);
  });
});

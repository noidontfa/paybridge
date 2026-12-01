import { generateApiKey, looksLikeApiKey } from './api-key-secret.js';

// ADR 0011: an API Key shows its Mode in its prefix.

describe('API Key secrets', () => {
  it.each([
    ['TEST', /^pb_test_[A-Za-z0-9_-]{43}$/, 'pb_test_'],
    ['LIVE', /^pb_live_[A-Za-z0-9_-]{43}$/, 'pb_live_'],
  ] as const)('a %s key starts with its Mode', (mode, pattern, start) => {
    const generated = generateApiKey(mode);

    expect(generated.key).toMatch(pattern);
    expect(generated.prefix).toMatch(new RegExp(`^${start}.{8}$`));
    expect(generated.key.startsWith(generated.prefix)).toBe(true);
  });

  it.each(['pb_live_abc', 'pb_test_abc'])('recognises %s', (value) => {
    expect(looksLikeApiKey(value)).toBe(true);
  });

  it.each(['pb_pk_live_abc', 'pb_other_abc', 'sk_test_abc'])(
    'does not recognise %s',
    (value) => {
      expect(looksLikeApiKey(value)).toBe(false);
    },
  );
});

import {
  InvalidAllowedOriginsError,
  isOriginAllowed,
  normaliseAllowedOrigins,
} from './publishable-key.js';

// The rules behind a Publishable Key's allowed origins. The HTTP behaviour is
// covered in test/identity/publishable-keys.int-spec.ts; production is not
// reachable there, so its rule is pinned here.

const production = { allowLocalhost: false };
const development = { allowLocalhost: true };

describe('allowed origins in production', () => {
  it.each([
    'http://localhost:5173',
    'https://localhost',
    'http://app.localhost:3000',
    'http://127.0.0.1:8080',
    'http://[::1]:8080',
  ])('refuses the local origin %s', (origin) => {
    expect(() => normaliseAllowedOrigins([origin], production)).toThrow(
      InvalidAllowedOriginsError,
    );
  });

  it('accepts public https origins', () => {
    expect(
      normaliseAllowedOrigins(['https://shop.example.com'], production),
    ).toEqual(['https://shop.example.com']);
  });
});

describe('allowed origins outside production', () => {
  it('accepts local origins over http', () => {
    expect(
      normaliseAllowedOrigins(
        ['http://localhost:5173', 'http://[::1]:8080'],
        development,
      ),
    ).toEqual(['http://localhost:5173', 'http://[::1]:8080']);
  });

  it('still requires https on a public host', () => {
    expect(() =>
      normaliseAllowedOrigins(['http://shop.example.com'], development),
    ).toThrow(InvalidAllowedOriginsError);
  });

  it('refuses more than 20 origins', () => {
    const many = Array.from({ length: 21 }, (_, i) => `https://s${i}.example.com`);
    expect(() => normaliseAllowedOrigins(many, development)).toThrow(
      InvalidAllowedOriginsError,
    );
  });
});

describe('matching a request Origin', () => {
  const key = {
    mode: 'LIVE' as const,
    allowedOrigins: ['https://shop.example.com'],
  };

  it.each([
    ['the exact origin', 'https://shop.example.com', true],
    ['the default port spelt out', 'https://shop.example.com:443', true],
    ['another port', 'https://shop.example.com:444', false],
    ['a subdomain', 'https://www.shop.example.com', false],
    ['no Origin', undefined, false],
    ['the opaque origin', 'null', false],
  ])('%s → %s', (_name, origin, allowed) => {
    expect(isOriginAllowed(key, origin)).toBe(allowed);
  });
});

// ADR 0011: a Test key may be used from a developer's own machine in every
// environment; a Live one keeps the rule above.
describe('a Test key', () => {
  it('may list local origins over http even in production', () => {
    expect(
      normaliseAllowedOrigins(
        ['http://localhost:5173', 'http://127.0.0.1:8080'],
        production,
        'TEST',
      ),
    ).toEqual(['http://localhost:5173', 'http://127.0.0.1:8080']);
  });

  it('still requires https on a public host', () => {
    expect(() =>
      normaliseAllowedOrigins(['http://shop.example.com'], production, 'TEST'),
    ).toThrow(InvalidAllowedOriginsError);
  });

  const testKey = {
    mode: 'TEST' as const,
    allowedOrigins: ['https://shop.example.com'],
  };

  it.each([
    ['http://localhost on any port', 'http://localhost:4321', true],
    ['http://localhost without a port', 'http://localhost', true],
    ['http://127.0.0.1 on any port', 'http://127.0.0.1:9999', true],
    ['its listed origin', 'https://shop.example.com', true],
    ['another public origin', 'https://evil.example.com', false],
    ['a public host over http', 'http://shop.example.com', false],
  ])('used from %s → %s', (_name, origin, allowed) => {
    expect(isOriginAllowed(testKey, origin)).toBe(allowed);
  });

  it('does not lend its local-origin rule to a Live key', () => {
    expect(
      isOriginAllowed({ ...testKey, mode: 'LIVE' }, 'http://localhost:4321'),
    ).toBe(false);
  });
});

describe('a Live key in production', () => {
  it('may not list local origins', () => {
    expect(() =>
      normaliseAllowedOrigins(['http://localhost:5173'], production, 'LIVE'),
    ).toThrow(InvalidAllowedOriginsError);
  });
});

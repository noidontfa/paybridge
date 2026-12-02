import { describe, expect, it } from 'vitest';
import { apiKeyStatus } from './api-key-status';

const expiresAt = '2027-02-23T03:00:00.000Z';

describe('apiKeyStatus', () => {
  it.each([
    ['a key with no expiry', null, null, '2030-01-01T00:00:00.000Z', 'active'],
    ['an Agent key before its expiry date', expiresAt, null, '2027-02-23T02:59:59.999Z', 'active'],
    ['an Agent key from its expiry date', expiresAt, null, expiresAt, 'expired'],
    ['a revoked key, expired or not', expiresAt, '2026-12-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z', 'revoked'],
  ])('shows %s', (_name, expires, revokedAt, now, status) => {
    expect(apiKeyStatus({ expiresAt: expires, revokedAt }, new Date(now))).toBe(status);
  });
});

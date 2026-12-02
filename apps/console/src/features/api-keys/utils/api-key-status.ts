import type { ApiKey } from '@/features/api-keys/api';

export type ApiKeyStatus = 'active' | 'expired' | 'revoked';

/** A revoked key stays "revoked" after its expiry date passes. */
export function apiKeyStatus(key: Pick<ApiKey, 'revokedAt' | 'expiresAt'>, now: Date): ApiKeyStatus {
  if (key.revokedAt) return 'revoked';
  if (key.expiresAt && new Date(key.expiresAt) <= now) return 'expired';
  return 'active';
}

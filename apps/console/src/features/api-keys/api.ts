/**
 * `/internal/api-keys`: an Organization's API Keys, of the Payments and Agent
 * kinds. Creating returns the full key once; listing never does.
 */
import { z } from 'zod';
import { request } from '@/services/client';

export const apiKeyKindSchema = z.enum(['PAYMENTS', 'AGENT']);
export type ApiKeyKind = z.infer<typeof apiKeyKindSchema>;

/** `label` is how to show the creator: the platform for a Super Admin, whose `name` is withheld. */
const creatorSchema = z.object({
  userId: z.string(),
  role: z.string(),
  name: z.string().nullable(),
  label: z.string().nullable(),
});

export const apiKeySchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: apiKeyKindSchema,
  prefix: z.string(),
  /** Null on keys made before creators were recorded. */
  createdBy: creatorSchema.nullable(),
  createdAt: z.string(),
  /** Null on a Payments key, which does not expire. */
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;

export const apiKeyListSchema = z.object({ items: z.array(apiKeySchema) });
export const createdApiKeySchema = apiKeySchema.extend({ key: z.string() });
export type CreatedApiKey = z.infer<typeof createdApiKeySchema>;

export const API_KEY_LABEL_MAX_LENGTH = 100;

export function listApiKeys(signal?: AbortSignal) {
  return request('/internal/api-keys', apiKeyListSchema, { signal });
}

export function createApiKey(input: { label: string; kind: ApiKeyKind }) {
  return request('/internal/api-keys', createdApiKeySchema, { method: 'POST', body: input });
}

/** The fixed list of Permissions every Agent key has; PayBridge defines it. */
export function listAgentKeyPermissions(signal?: AbortSignal) {
  return request('/internal/api-keys/agent-permissions', z.object({ permissions: z.array(z.string()) }), { signal });
}

export function revokeApiKey(id: string) {
  return request(`/internal/api-keys/${encodeURIComponent(id)}/revoke`, z.object({ revoked: z.boolean() }), {
    method: 'POST',
    body: {},
  });
}

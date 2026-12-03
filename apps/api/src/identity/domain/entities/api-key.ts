import type { UserActor } from '../../../common/principal/actor.js';
import type { Mode } from '../../../common/organization-scope.js';

/**
 * What a key is for (ADR 0013): a Payments key calls the public payments API;
 * an Agent key lets a tool such as an AI coding assistant set up Test Mode.
 */
export const API_KEY_KINDS = ['PAYMENTS', 'AGENT'] as const;
export type ApiKeyKind = (typeof API_KEY_KINDS)[number];

/**
 * An Organization's secret credential. The database keeps a hash and a
 * recognisable prefix; the full key is shown once.
 */
export interface ApiKey {
  readonly id: string;
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  /** Stored on the key; the prefix does not show it. Never changes. */
  readonly kind: ApiKeyKind;
  readonly label: string;
  /** The first characters of the key, safe to show (`pb_live_ab12cd34`). */
  readonly prefix: string;
  readonly keyHash: string;
  /**
   * The User who created it, with the Role they held then. Null for keys made
   * before creators were recorded, and seeded ones.
   */
  readonly createdBy: UserActor | null;
  readonly createdAt: Date;
  /** When an Agent key stops working; a Payments key does not expire. */
  readonly expiresAt: Date | null;
  readonly lastUsedAt: Date | null;
  readonly revokedAt: Date | null;
}

export type NewApiKey = Pick<
  ApiKey,
  | 'id'
  | 'kind'
  | 'label'
  | 'prefix'
  | 'keyHash'
  | 'createdBy'
  | 'createdAt'
  | 'expiresAt'
>;

/** How many API Keys of each kind an Organization has in working order. */
export type ApiKeyCounts = Readonly<Record<ApiKeyKind, number>>;

export const NO_API_KEYS: ApiKeyCounts = { PAYMENTS: 0, AGENT: 0 };

export const AGENT_KEY_LIFETIME_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** When a key of this kind, created in this Mode at this time, stops working. */
export function apiKeyExpiry(
  kind: ApiKeyKind,
  mode: Mode,
  createdAt: Date,
): Date | null {
  if (kind !== 'AGENT') return null;
  // An agent only ever sets up Test Mode (ADR 0013).
  if (mode !== 'TEST') throw new AgentKeyModeError();
  return new Date(createdAt.getTime() + AGENT_KEY_LIFETIME_DAYS * DAY_MS);
}

/** Neither revoked nor expired at `at`. */
export function isWorkingApiKey(
  key: Pick<ApiKey, 'revokedAt' | 'expiresAt'>,
  at: Date,
): boolean {
  return !key.revokedAt && (!key.expiresAt || key.expiresAt > at);
}

export class AgentKeyModeError extends Error {
  constructor() {
    super('An Agent key can be created only in Test Mode');
    this.name = 'AgentKeyModeError';
  }
}

export const API_KEY_LABEL_MAX = 100;

export class InvalidApiKeyLabelError extends Error {
  constructor() {
    super(`An API Key needs a label of 1 to ${API_KEY_LABEL_MAX} characters`);
    this.name = 'InvalidApiKeyLabelError';
  }
}

export class ApiKeyNotFoundError extends Error {
  constructor(readonly apiKeyId: string) {
    super(`API Key ${apiKeyId} not found`);
    this.name = 'ApiKeyNotFoundError';
  }
}

/**
 * The key is unknown, revoked, expired, of a kind this surface does not take, or its
 * Organization is suspended.
 */
export class InvalidApiKeyError extends Error {
  constructor() {
    super('A valid API Key is required');
    this.name = 'InvalidApiKeyError';
  }
}

export function normaliseApiKeyLabel(label: string): string {
  const trimmed = label.trim();
  if (trimmed.length === 0 || trimmed.length > API_KEY_LABEL_MAX) {
    throw new InvalidApiKeyLabelError();
  }
  return trimmed;
}

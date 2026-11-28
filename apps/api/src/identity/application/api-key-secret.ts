import { createHash, randomBytes } from 'node:crypto';
import type { Mode } from '../../common/organization-scope.js';

/**
 * Every API Key starts with its Mode's prefix, so a leaked one is easy to
 * recognise and nobody mistakes a Test key for a Live one (ADR 0011).
 */
export const API_KEY_PREFIXES: Readonly<Record<Mode, string>> = {
  LIVE: 'pb_live_',
  TEST: 'pb_test_',
};
/** Characters of the key, after its prefix, kept in clear text for display. */
const DISPLAY_LENGTH = 8;

export interface GeneratedApiKey {
  readonly key: string;
  readonly prefix: string;
  readonly keyHash: string;
}

/**
 * A key has 256 bits of randomness, so a plain SHA-256 is enough to store
 * it (no password-style stretching is needed).
 */
export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function generateApiKey(mode: Mode): GeneratedApiKey {
  const start = API_KEY_PREFIXES[mode];
  const key = `${start}${randomBytes(32).toString('base64url')}`;
  return {
    key,
    prefix: key.slice(0, start.length + DISPLAY_LENGTH),
    keyHash: hashApiKey(key),
  };
}

/**
 * Whether a value has an API Key's shape. The prefix only says what it looks
 * like: the stored row, not the prefix, decides the key's Mode.
 */
export function looksLikeApiKey(value: string): boolean {
  return (
    Object.values(API_KEY_PREFIXES).some((start) => value.startsWith(start)) &&
    value.length <= 200
  );
}

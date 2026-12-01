import { randomBytes } from 'node:crypto';
import type { Mode } from '../../common/organization-scope.js';

/**
 * Every Publishable Key starts with this, distinct from API Keys
 * (`pb_live_`, `pb_test_`), so neither can be mistaken for the other. Keys
 * made before Modes existed have nothing after it but random characters and
 * are Live.
 */
export const PUBLISHABLE_KEY_PREFIX = 'pb_pk_';

/** A new key's prefix: its Mode is visible (ADR 0011). */
export const PUBLISHABLE_KEY_PREFIXES: Readonly<Record<Mode, string>> = {
  LIVE: `${PUBLISHABLE_KEY_PREFIX}live_`,
  TEST: `${PUBLISHABLE_KEY_PREFIX}test_`,
};

/**
 * A new key. It is public, but it is unguessable so that nobody can use an
 * Organization's checkout without having seen one of its pages.
 */
export function generatePublishableKey(mode: Mode): string {
  return `${PUBLISHABLE_KEY_PREFIXES[mode]}${randomBytes(24).toString('base64url')}`;
}

/**
 * Whether a value has a Publishable Key's shape. The stored row, not the
 * prefix, decides the key's Mode: a legacy key's random part may itself
 * begin with `test_`.
 */
export function looksLikePublishableKey(value: string): boolean {
  return value.startsWith(PUBLISHABLE_KEY_PREFIX) && value.length <= 200;
}

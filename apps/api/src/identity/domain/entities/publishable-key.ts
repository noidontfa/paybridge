import type { Mode } from '../../../common/organization-scope.js';
import type { Actor } from '../../../common/principal/actor.js';
/**
 * Who made a change to a credential: kept on the row so the Console can show
 * it (the one Actor shape every module records). A Super Admin is shown as
 * the platform.
 */
export type { Actor };

/**
 * An Organization's public key for Customers' browsers (ADR 0009). It works
 * only on the checkout endpoints and only from its allowed origins. It is not
 * secret, so it is stored in clear and can be shown again at any time.
 */
export interface PublishableKey {
  readonly id: string;
  readonly organizationId: string;
  /** Live or Test (ADR 0011); the same as the Organization scope it was written in. */
  readonly mode: Mode;
  readonly label: string;
  readonly key: string;
  /** Normalised origins (`https://shop.example.com:8443`), at least one. */
  readonly allowedOrigins: readonly string[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly revokedAt: Date | null;
  readonly createdBy: Actor | null;
  readonly updatedBy: Actor | null;
}

export type NewPublishableKey = Pick<
  PublishableKey,
  'id' | 'organizationId' | 'label' | 'key' | 'allowedOrigins' | 'createdBy'
> & { readonly createdAt: Date };

export const PUBLISHABLE_KEY_LABEL_MAX = 100;
export const ALLOWED_ORIGINS_MAX = 20;
const ORIGIN_LENGTH_MAX = 200;

export class InvalidPublishableKeyLabelError extends Error {
  constructor() {
    super(
      `A Publishable Key needs a label of 1 to ${PUBLISHABLE_KEY_LABEL_MAX} characters`,
    );
    this.name = 'InvalidPublishableKeyLabelError';
  }
}

export class InvalidAllowedOriginsError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'InvalidAllowedOriginsError';
  }
}

export class PublishableKeyNotFoundError extends Error {
  constructor(readonly publishableKeyId: string) {
    super(`Publishable Key ${publishableKeyId} not found`);
    this.name = 'PublishableKeyNotFoundError';
  }
}

export class PublishableKeyRevokedError extends Error {
  constructor(readonly publishableKeyId: string) {
    super(`Publishable Key ${publishableKeyId} is revoked`);
    this.name = 'PublishableKeyRevokedError';
  }
}

/** The key is unknown or revoked. */
export class InvalidPublishableKeyError extends Error {
  constructor() {
    super('A valid Publishable Key is required');
    this.name = 'InvalidPublishableKeyError';
  }
}

/**
 * A valid key, used from an allowed origin, of a suspended Organization: the
 * checkout answers "unavailable" rather than "invalid key".
 */
export class CheckoutOrganizationSuspendedError extends Error {
  constructor() {
    super('Payment is not available right now');
    this.name = 'CheckoutOrganizationSuspendedError';
  }
}

/** The request's `Origin` is missing or not one of the key's allowed origins. */
export class OriginNotAllowedError extends Error {
  constructor() {
    super('This website is not allowed to use this Publishable Key');
    this.name = 'OriginNotAllowedError';
  }
}

export function normalisePublishableKeyLabel(label: string): string {
  const trimmed = label.trim();
  if (trimmed.length === 0 || trimmed.length > PUBLISHABLE_KEY_LABEL_MAX) {
    throw new InvalidPublishableKeyLabelError();
  }
  return trimmed;
}

/** Hosts that only exist on the developer's own machine. */
export function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  );
}

/**
 * The origin (scheme, host and port) a value names, or null when it is not
 * exactly an origin: a path, query, fragment, credentials or wildcard make it
 * something else. The default port is dropped (`https://a.com:443` is
 * `https://a.com`).
 */
export function parseOrigin(value: string): URL | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > ORIGIN_LENGTH_MAX || trimmed.includes('*')) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  const exact =
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username &&
    !url.password &&
    url.pathname === '/' &&
    !url.search &&
    !url.hash &&
    !trimmed.endsWith('?') &&
    !trimmed.endsWith('#');
  return exact ? url : null;
}

/**
 * Validates and normalises a key's allowed origins: at least one, each an
 * origin, HTTPS except on a local host, and local hosts only for a Test key
 * or when `allowLocalhost` (outside production). Duplicates collapse, order
 * is kept.
 */
export function normaliseAllowedOrigins(
  values: readonly string[],
  rules: { readonly allowLocalhost: boolean },
  mode: Mode = 'LIVE',
): string[] {
  const allowLocalhost = rules.allowLocalhost || mode === 'TEST';
  if (values.length === 0) {
    throw new InvalidAllowedOriginsError(
      'A Publishable Key needs at least one allowed origin',
    );
  }
  const origins: string[] = [];
  for (const value of values) {
    const url = parseOrigin(value);
    if (!url) {
      throw new InvalidAllowedOriginsError(
        `"${value}" is not an origin (scheme, host and optional port)`,
      );
    }
    const local = isLocalHost(url.hostname);
    if (local && !allowLocalhost) {
      throw new InvalidAllowedOriginsError(
        `"${value}" is a local origin, which is allowed only outside production`,
      );
    }
    if (!local && url.protocol !== 'https:') {
      throw new InvalidAllowedOriginsError(`"${value}" must use https`);
    }
    if (!origins.includes(url.origin)) origins.push(url.origin);
  }
  if (origins.length > ALLOWED_ORIGINS_MAX) {
    throw new InvalidAllowedOriginsError(
      `A Publishable Key allows at most ${ALLOWED_ORIGINS_MAX} origins`,
    );
  }
  return origins;
}

/**
 * Whether a request's `Origin` header is one of the key's allowed origins. A
 * Test key is also accepted from `http://localhost` and `http://127.0.0.1` on
 * any port, in every environment, so a developer can try it on their own
 * machine without listing each port (ADR 0011).
 */
export function isOriginAllowed(
  key: Pick<PublishableKey, 'allowedOrigins' | 'mode'>,
  origin: string | undefined,
): boolean {
  if (!origin) return false;
  const url = parseOrigin(origin);
  if (url === null) return false;
  if (key.mode === 'TEST' && isDeveloperMachine(url)) return true;
  return key.allowedOrigins.includes(url.origin);
}

function isDeveloperMachine(url: URL): boolean {
  return (
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  );
}

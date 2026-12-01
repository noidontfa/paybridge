// The Organization scope every repository method takes first (ADR 0006): in
// Payment Core, checkout, webhooks and identity's keys.
//
// Isolation is enforced in application code, not by Postgres RLS: a query that
// touches Organization data names the Organization it is allowed to see, and
// `isolation.spec.ts` fails the build when a repository method has no scope.
// The scope comes from the authenticated principal, never from a request body
// or query parameter.
//
// A scope for one Organization also names one Mode (ADR 0011): Live or Test.
// Every Mode-owned row carries its Mode, and a query on one filters by it as
// well as by the Organization, so nothing in one Mode sees the other.

/** The two worlds inside every Organization (ADR 0011). */
export const MODES = ['LIVE', 'TEST'] as const;
export type Mode = (typeof MODES)[number];

/** How the public API and Webhooks spell a Mode: `"live"` or `"test"`. */
export type PublicMode = Lowercase<Mode>;

export function publicModeOf(mode: Mode): PublicMode {
  return mode === 'TEST' ? 'test' : 'live';
}

export function isMode(value: unknown): value is Mode {
  return (MODES as readonly unknown[]).includes(value);
}

/** Exactly one Organization in one Mode: what writes and ordinary reads use. */
export interface OrganizationScope {
  readonly kind: 'organization';
  readonly organizationId: string;
  readonly mode: Mode;
}

/**
 * Every Organization, in both Modes. Only operator read models for a Super
 * Admin, and system jobs (sweeps, workers, retention) that act on ids they
 * already hold, may ask for it, and they must say so explicitly. Code that
 * loads a row with it builds the next scope from the row's Organization and
 * Mode (`scopeOfRow`).
 */
export interface AllOrganizations {
  readonly kind: 'all';
}

/** What a read accepts: one Organization, or all of them when asked for. */
export type ReadScope = OrganizationScope | AllOrganizations;

export const ALL_ORGANIZATIONS: AllOrganizations = { kind: 'all' };

export function organizationScope(
  organizationId: string,
  mode: Mode,
): OrganizationScope {
  // A missing Mode would drop the Mode filter from every query: fail loudly.
  if (!isMode(mode)) throw new Error(`Unknown Mode "${String(mode)}"`);
  return { kind: 'organization', organizationId, mode };
}

/** The scope a row lives in: its own Organization and Mode. */
export function scopeOfRow(row: {
  readonly organizationId: string;
  readonly mode: Mode;
}): OrganizationScope {
  return organizationScope(row.organizationId, row.mode);
}

/**
 * The `where` fragment that limits a query to the scope's Organization and
 * Mode; empty for `all`. Spread it into every `where` on a Mode-owned table.
 */
export function scopeWhere(scope: ReadScope): {
  organizationId?: string;
  mode?: Mode;
} {
  return scope.kind === 'organization'
    ? { organizationId: scope.organizationId, mode: scope.mode }
    : {};
}

/** The columns a new Mode-owned row takes from its scope. Spread it into every `create`. */
export function scopeData(scope: OrganizationScope): {
  organizationId: string;
  mode: Mode;
} {
  return { organizationId: scope.organizationId, mode: scope.mode };
}

/**
 * A child row (an attempt of a Payment, a delivery to a Webhook Endpoint, ...)
 * was written in a scope whose Organization or Mode is not its parent's.
 */
export class ScopeMismatchError extends Error {
  override readonly name = 'ScopeMismatchError';
  constructor(child: string, parent: string) {
    super(
      `A ${child} must be in the same Organization and Mode as its ${parent}`,
    );
  }
}

/**
 * Refuses a child row whose parent is not in the child's scope: pass the
 * parent as looked up with the child's Organization and Mode (null when it
 * is not there).
 */
export function requireParentInScope(
  parent: unknown,
  child: string,
  parentName: string,
): void {
  if (parent === null || parent === undefined) {
    throw new ScopeMismatchError(child, parentName);
  }
}

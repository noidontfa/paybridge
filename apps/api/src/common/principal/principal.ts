import type { Mode } from '../organization-scope.js';
import type { AgentActor } from './actor.js';
/** The signed-in User behind an operator request, from a verified access token. */
export interface PrincipalUser {
  readonly id: string;
  /** The Role the User held when the token was issued. */
  readonly role: string;
  readonly permissions: readonly string[];
  /** The User's name, set once a sensitive write has re-read them. */
  readonly name?: string;
}

/**
 * A Customer's browser using a Publishable Key (ADR 0009): accepted only by
 * checkout endpoints. Set together with `user: null`.
 */
export interface CheckoutCredential {
  readonly publishableKeyId: string;
  /** The key's allowed origins (scheme, host and port). */
  readonly allowedOrigins: readonly string[];
  /** The request's `Origin`, one of `allowedOrigins`. */
  readonly origin: string;
}

/**
 * A tool using an Agent-kind API Key (ADR 0013): accepted only by agent
 * routes. Set together with `user: null`.
 */
export interface AgentCredential {
  /** The key and its creator, as a change is recorded (ADR 0014). */
  readonly actor: AgentActor;
  /** The fixed list PayBridge gives every Agent key. */
  readonly permissions: readonly string[];
}

/**
 * The authenticated caller, as Payment Core sees it (ADR 0006). Core never
 * reads identity tables: it receives this, and takes the Organization scope
 * of every query from it, never from a request body or query parameter.
 */
export interface Principal {
  /**
   * The Organization the caller works in. For a Super Admin: the one they
   * chose, or null when they chose none or "all Organizations".
   */
  readonly organizationId: string | null;
  /**
   * Live or Test (ADR 0011): every Organization-scoped call runs in it. Set by
   * the identity module from the credential (an API or Publishable Key's own
   * Mode, or for a User the Console's `X-Mode` header), never from a request
   * body or query parameter.
   */
  readonly mode: Mode;
  /** A Super Admin reading across every Organization. Reads only. */
  readonly allOrganizations?: boolean;
  /** Set on operator requests (a User); null on the public payments API. */
  readonly user: PrincipalUser | null;
  /** Set only on checkout endpoints, for a Publishable Key. */
  readonly checkout?: CheckoutCredential;
  /** Set only on agent routes, for an Agent key. */
  readonly agent?: AgentCredential;
}

/** The request property the identity module's guard sets. */
export const PRINCIPAL_REQUEST_KEY = 'principal';

/** The header a Super Admin's chosen Organization (or `all`) travels in. */
export const ORGANIZATION_HEADER = 'x-organization-id';

/**
 * The Mode a User chose with the Console's Mode toggle (`live` or `test`, any
 * letter case). Honoured for every User, because a Mode is not a privilege;
 * missing or anything else means Live.
 */
export const MODE_HEADER = 'x-mode';

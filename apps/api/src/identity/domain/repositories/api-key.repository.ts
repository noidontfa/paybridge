import type {
  OrganizationScope,
  ReadScope,
} from '../../../common/organization-scope.js';
import type { ApiKey, ApiKeyCounts, NewApiKey } from '../entities/api-key.js';

/**
 * Persistence port for API Keys. Every method takes the Organization scope
 * first (ADR 0006, ADR 0011): a key of another Organization or Mode is simply
 * not found. Implemented in `infrastructure/prisma`.
 */
export abstract class ApiKeyRepository {
  abstract create(scope: OrganizationScope, key: NewApiKey): Promise<ApiKey>;
  /**
   * The key a caller presented. Before it is found nobody knows its
   * Organization or Mode, so authentication asks across all of them.
   */
  abstract findByHash(
    scope: ReadScope,
    keyHash: string,
  ): Promise<ApiKey | null>;
  /** The Organization's keys in the scope's Mode, newest first. */
  abstract list(scope: OrganizationScope): Promise<ApiKey[]>;
  /**
   * Keys neither revoked nor expired at `at`, in both Modes, counted by kind
   * for each Organization of the scope that has any (the platform's view).
   */
  abstract countWorkingByKind(
    scope: ReadScope,
    at: Date,
  ): Promise<ReadonlyMap<string, ApiKeyCounts>>;
  /** Revokes a key of the scope; false when it has no such key. */
  abstract revoke(
    scope: OrganizationScope,
    id: string,
    at: Date,
  ): Promise<boolean>;
  abstract touch(scope: OrganizationScope, id: string, at: Date): Promise<void>;
}

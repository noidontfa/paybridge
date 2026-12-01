import { Inject, Injectable } from '@nestjs/common';
import {
  ALL_ORGANIZATIONS,
  organizationScope,
  type OrganizationScope,
} from '../../../common/organization-scope.js';
import {
  ApiKeyNotFoundError,
  InvalidApiKeyError,
  normaliseApiKeyLabel,
  type ApiKey,
} from '../../domain/entities/api-key.js';
import { newIdentityId } from '../../domain/ids.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import { IdentityClock } from '../../domain/services/clock.js';
import { OrganizationRepository } from '../../domain/repositories/organization.repository.js';
import { generateApiKey, hashApiKey, looksLikeApiKey } from '../api-key-secret.js';

export interface CreatedApiKey {
  readonly apiKey: ApiKey;
  /** The full key. It exists only in this result and is never stored. */
  readonly key: string;
}

/** Creates a key for an Organization; the full key is returned once. */
@Injectable()
export class CreateApiKey {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
  ) {}

  async execute(
    scope: OrganizationScope,
    label: string,
  ): Promise<CreatedApiKey> {
    const normalised = normaliseApiKeyLabel(label);
    const generated = generateApiKey(scope.mode);
    const apiKey = await this.runner.repositories.apiKeys.create(scope, {
      id: newIdentityId(),
      label: normalised,
      prefix: generated.prefix,
      keyHash: generated.keyHash,
    });
    return { apiKey, key: generated.key };
  }
}

@Injectable()
export class ListApiKeys {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
  ) {}

  execute(scope: OrganizationScope): Promise<ApiKey[]> {
    return this.runner.repositories.apiKeys.list(scope);
  }
}

/** Revokes a key of the Organization. Revoking twice is harmless. */
@Injectable()
export class RevokeApiKey {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(IdentityClock) private readonly clock: IdentityClock,
  ) {}

  async execute(scope: OrganizationScope, id: string): Promise<void> {
    const found = await this.runner.repositories.apiKeys.revoke(
      scope,
      id,
      this.clock.now(),
    );
    if (!found) throw new ApiKeyNotFoundError(id);
  }
}

/**
 * Finds the Organization and Mode behind a presented key. An unknown or revoked key,
 * or one of a suspended Organization, is refused; a good one has its
 * last-used time recorded.
 */
@Injectable()
export class AuthenticateApiKey {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(IdentityClock) private readonly clock: IdentityClock,
    @Inject(OrganizationRepository)
    private readonly organizations: OrganizationRepository,
  ) {}

  async execute(presented: string): Promise<OrganizationScope> {
    if (!looksLikeApiKey(presented)) throw new InvalidApiKeyError();
    const keys = this.runner.repositories.apiKeys;
    const stored = await keys.findByHash(
      ALL_ORGANIZATIONS,
      hashApiKey(presented),
    );
    if (!stored || stored.revokedAt) throw new InvalidApiKeyError();
    const organization = await this.organizations.findById(
      stored.organizationId,
    );
    if (!organization || organization.status !== 'ACTIVE') {
      throw new InvalidApiKeyError();
    }
    // The request runs in the key's own Organization and Mode (ADR 0011).
    const scope = organizationScope(stored.organizationId, stored.mode);
    await keys.touch(scope, stored.id, this.clock.now());
    return scope;
  }
}

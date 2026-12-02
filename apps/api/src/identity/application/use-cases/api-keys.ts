import { Inject, Injectable } from '@nestjs/common';
import {
  ALL_ORGANIZATIONS,
  organizationScope,
  type OrganizationScope,
} from '../../../common/organization-scope.js';
import type { UserActor } from '../../../common/principal/actor.js';
import {
  ApiKeyNotFoundError,
  apiKeyExpiry,
  InvalidApiKeyError,
  normaliseApiKeyLabel,
  type ApiKey,
  type ApiKeyCounts,
  type ApiKeyKind,
} from '../../domain/entities/api-key.js';
import { newIdentityId } from '../../domain/ids.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import { IdentityClock } from '../../domain/services/clock.js';
import { OrganizationRepository } from '../../domain/repositories/organization.repository.js';
import {
  generateApiKey,
  hashApiKey,
  looksLikeApiKey,
} from '../api-key-secret.js';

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
    @Inject(IdentityClock) private readonly clock: IdentityClock,
  ) {}

  async execute(
    scope: OrganizationScope,
    input: { label: string; kind: ApiKeyKind },
    createdBy: UserActor,
  ): Promise<CreatedApiKey> {
    const label = normaliseApiKeyLabel(input.label);
    const createdAt = this.clock.now();
    const expiresAt = apiKeyExpiry(input.kind, scope.mode, createdAt);
    const generated = generateApiKey(scope.mode);
    const apiKey = await this.runner.repositories.apiKeys.create(scope, {
      id: newIdentityId(),
      kind: input.kind,
      label,
      prefix: generated.prefix,
      keyHash: generated.keyHash,
      createdBy,
      createdAt,
      expiresAt,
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

/** Every Organization's working keys by kind, for the platform's view. */
@Injectable()
export class CountApiKeys {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(IdentityClock) private readonly clock: IdentityClock,
  ) {}

  execute(): Promise<ReadonlyMap<string, ApiKeyCounts>> {
    return this.runner.repositories.apiKeys.countWorkingByKind(
      ALL_ORGANIZATIONS,
      this.clock.now(),
    );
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
 * Finds the Organization and Mode behind a key presented to the public
 * payments API. An unknown or revoked key, an Agent key (ADR 0013), or one of
 * a suspended Organization is refused; a good one has its last-used time
 * recorded.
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
    if (!stored || stored.revokedAt || stored.kind !== 'PAYMENTS') {
      throw new InvalidApiKeyError();
    }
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

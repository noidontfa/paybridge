import {
  scopeData,
  scopeWhere,
  type OrganizationScope,
  type ReadScope,
} from '../../../common/organization-scope.js';
import type { ApiKey, NewApiKey } from '../../domain/entities/api-key.js';
import { ApiKeyRepository } from '../../domain/repositories/api-key.repository.js';
import type { DbContext } from './db.js';

/** API Keys in `iam_api_keys`, by hash only. */
export class PrismaApiKeyRepository extends ApiKeyRepository {
  constructor(private readonly ctx: DbContext) {
    super();
  }

  create(scope: OrganizationScope, key: NewApiKey): Promise<ApiKey> {
    return this.ctx.db.apiKey.create({ data: { ...key, ...scopeData(scope) } });
  }

  findByHash(scope: ReadScope, keyHash: string): Promise<ApiKey | null> {
    return this.ctx.db.apiKey.findFirst({
      where: { keyHash, ...scopeWhere(scope) },
    });
  }

  list(scope: OrganizationScope): Promise<ApiKey[]> {
    return this.ctx.db.apiKey.findMany({
      where: scopeData(scope),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async revoke(
    scope: OrganizationScope,
    id: string,
    at: Date,
  ): Promise<boolean> {
    const found = await this.ctx.db.apiKey.findFirst({
      where: { id, ...scopeData(scope) },
    });
    if (!found) return false;
    await this.ctx.db.apiKey.updateMany({
      where: { id, ...scopeData(scope), revokedAt: null },
      data: { revokedAt: at },
    });
    return true;
  }

  async touch(scope: OrganizationScope, id: string, at: Date): Promise<void> {
    await this.ctx.db.apiKey.updateMany({
      where: { id, ...scopeData(scope) },
      data: { lastUsedAt: at },
    });
  }
}

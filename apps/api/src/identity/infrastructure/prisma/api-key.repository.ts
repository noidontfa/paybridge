import {
  scopeData,
  scopeWhere,
  type OrganizationScope,
  type ReadScope,
} from '../../../common/organization-scope.js';
import { roleOf } from '../../../common/principal/actor.js';
import type { ApiKey as ApiKeyRow } from '../../../generated/prisma/client.js';
import {
  NO_API_KEYS,
  type ApiKey,
  type ApiKeyCounts,
  type NewApiKey,
} from '../../domain/entities/api-key.js';
import { ApiKeyRepository } from '../../domain/repositories/api-key.repository.js';
import type { DbContext } from './db.js';

function toApiKey({
  createdByUserId,
  createdByRole,
  createdByName,
  ...key
}: ApiKeyRow): ApiKey {
  return {
    ...key,
    createdBy:
      createdByUserId && createdByRole
        ? {
            userId: createdByUserId,
            role: roleOf(createdByRole),
            name: createdByName ?? '',
          }
        : null,
  };
}

/** API Keys in `iam_api_keys`, by hash only. */
export class PrismaApiKeyRepository extends ApiKeyRepository {
  constructor(private readonly ctx: DbContext) {
    super();
  }

  async create(scope: OrganizationScope, key: NewApiKey): Promise<ApiKey> {
    const { createdBy, ...data } = key;
    const row = await this.ctx.db.apiKey.create({
      data: {
        ...data,
        createdByUserId: createdBy?.userId,
        createdByRole: createdBy?.role,
        createdByName: createdBy?.name,
        ...scopeData(scope),
      },
    });
    return toApiKey(row);
  }

  async findByHash(scope: ReadScope, keyHash: string): Promise<ApiKey | null> {
    const row = await this.ctx.db.apiKey.findFirst({
      where: { keyHash, ...scopeWhere(scope) },
    });
    return row ? toApiKey(row) : null;
  }

  async list(scope: OrganizationScope): Promise<ApiKey[]> {
    const rows = await this.ctx.db.apiKey.findMany({
      where: scopeData(scope),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toApiKey);
  }

  async countWorkingByKind(
    scope: ReadScope,
    at: Date,
  ): Promise<ReadonlyMap<string, ApiKeyCounts>> {
    const groups = await this.ctx.db.apiKey.groupBy({
      by: ['organizationId', 'kind'],
      where: {
        ...scopeWhere(scope),
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: at } }],
      },
      _count: { _all: true },
    });
    const counts = new Map<string, ApiKeyCounts>();
    for (const group of groups) {
      counts.set(group.organizationId, {
        ...(counts.get(group.organizationId) ?? NO_API_KEYS),
        [group.kind]: group._count._all,
      });
    }
    return counts;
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

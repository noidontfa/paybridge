import {
  actorFromRecord,
  recordActor,
} from '../../../common/principal/actor.js';
import {
  scopeData,
  scopeWhere,
  type OrganizationScope,
  type ReadScope,
} from '../../../common/organization-scope.js';
import type { PublishableKey as PublishableKeyRow } from '../../../generated/prisma/client.js';
import type {
  Actor,
  NewPublishableKey,
  PublishableKey,
} from '../../domain/entities/publishable-key.js';
import { PublishableKeyRepository } from '../../domain/repositories/publishable-key.repository.js';
import type { DbContext } from './db.js';

/** Null where no writer was recorded (a seeded or older row). */
const writer = (columns: {
  userId: string | null;
  role: string | null;
  name: string | null;
  apiKeyId: string | null;
  apiKeyLabel: string | null;
}): Actor | null => {
  const { userId, role, name } = columns;
  return userId && role
    ? actorFromRecord({ ...columns, userId, role, name: name ?? '' })
    : null;
};

function toEntity(row: PublishableKeyRow): PublishableKey {
  return {
    id: row.id,
    organizationId: row.organizationId,
    mode: row.mode,
    label: row.label,
    key: row.key,
    allowedOrigins: row.allowedOrigins,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    revokedAt: row.revokedAt,
    createdBy: writer({
      userId: row.createdByUserId,
      role: row.createdByRole,
      name: row.createdByName,
      apiKeyId: row.createdByApiKeyId,
      apiKeyLabel: row.createdByApiKeyLabel,
    }),
    updatedBy: writer({
      userId: row.updatedByUserId,
      role: row.updatedByRole,
      name: row.updatedByName,
      apiKeyId: row.updatedByApiKeyId,
      apiKeyLabel: row.updatedByApiKeyLabel,
    }),
  };
}

const createdByColumns = (by: Actor | null) => {
  const record = by && recordActor(by);
  return {
    createdByUserId: record?.userId ?? null,
    createdByRole: record?.role ?? null,
    createdByName: record?.name ?? null,
    createdByApiKeyId: record?.apiKeyId ?? null,
    createdByApiKeyLabel: record?.apiKeyLabel ?? null,
  };
};

const updatedByColumns = (by: Actor | null) => {
  const record = by && recordActor(by);
  return {
    updatedByUserId: record?.userId ?? null,
    updatedByRole: record?.role ?? null,
    updatedByName: record?.name ?? null,
    updatedByApiKeyId: record?.apiKeyId ?? null,
    updatedByApiKeyLabel: record?.apiKeyLabel ?? null,
  };
};

/** Publishable Keys in `iam_publishable_keys`, stored in clear (not secret). */
export class PrismaPublishableKeyRepository extends PublishableKeyRepository {
  constructor(private readonly ctx: DbContext) {
    super();
  }

  async create(
    scope: OrganizationScope,
    key: NewPublishableKey,
  ): Promise<PublishableKey> {
    const row = await this.ctx.db.publishableKey.create({
      data: {
        id: key.id,
        ...scopeData(scope),
        label: key.label,
        key: key.key,
        allowedOrigins: [...key.allowedOrigins],
        createdAt: key.createdAt,
        updatedAt: key.createdAt,
        ...createdByColumns(key.createdBy),
        ...updatedByColumns(key.createdBy),
      },
    });
    return toEntity(row);
  }

  async findByKey(
    scope: ReadScope,
    key: string,
  ): Promise<PublishableKey | null> {
    const row = await this.ctx.db.publishableKey.findFirst({
      where: {
        key,
        ...scopeWhere(scope),
      },
    });
    return row ? toEntity(row) : null;
  }

  async findById(
    scope: OrganizationScope,
    id: string,
  ): Promise<PublishableKey | null> {
    const row = await this.ctx.db.publishableKey.findFirst({
      where: { id, ...scopeData(scope) },
    });
    return row ? toEntity(row) : null;
  }

  async list(scope: OrganizationScope): Promise<PublishableKey[]> {
    const rows = await this.ctx.db.publishableKey.findMany({
      where: { ...scopeData(scope) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toEntity);
  }

  async setAllowedOrigins(
    scope: OrganizationScope,
    id: string,
    allowedOrigins: readonly string[],
    by: Actor,
    at: Date,
  ): Promise<PublishableKey> {
    const where = { id, ...scopeData(scope) };
    await this.ctx.db.publishableKey.updateMany({
      where,
      data: {
        allowedOrigins: [...allowedOrigins],
        updatedAt: at,
        ...updatedByColumns(by),
      },
    });
    const row = await this.ctx.db.publishableKey.findFirstOrThrow({ where });
    return toEntity(row);
  }

  async revoke(
    scope: OrganizationScope,
    id: string,
    by: Actor,
    at: Date,
  ): Promise<void> {
    await this.ctx.db.publishableKey.updateMany({
      where: { id, ...scopeData(scope), revokedAt: null },
      data: { revokedAt: at, updatedAt: at, ...updatedByColumns(by) },
    });
  }
}

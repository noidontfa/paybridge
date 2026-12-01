import { Prisma } from '../../../generated/prisma/client.js';
import type { ReadScope } from '../../domain/value-objects/organization-scope.js';

export {
  requireParentInScope,
  scopeData,
  scopeWhere,
} from '../../../common/organization-scope.js';

/**
 * The SQL condition for a raw query on a Mode-owned table: the Organization
 * column equals the scope's Organization and the `mode` column of the same
 * table alias its Mode, or TRUE for `all`. `column` is the Organization
 * column, optionally qualified (`p.organization_id`).
 */
export function scopeSql(scope: ReadScope, column: string): Prisma.Sql {
  if (scope.kind !== 'organization') return Prisma.sql`TRUE`;
  const dot = column.lastIndexOf('.');
  const modeColumn = dot === -1 ? 'mode' : `${column.slice(0, dot)}.mode`;
  return Prisma.sql`${Prisma.raw(column)} = ${scope.organizationId}::uuid AND ${Prisma.raw(modeColumn)} = ${scope.mode}::iam_mode`;
}

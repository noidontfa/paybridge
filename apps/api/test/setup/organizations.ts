import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { DEFAULT_ORGANIZATION_ID } from '../../src/identity/domain/entities/organization.js';
import { connectFakeGateway } from './reset-db.js';
import {
  organizationScope,
  type Mode,
} from '../../src/payment-core/domain/value-objects/organization-scope.js';

export { DEFAULT_ORGANIZATION_ID };

/** A second Organization, for isolation tests. Create it with `ensureOtherOrganization`. */
export const OTHER_ORGANIZATION_ID = '00000000-0000-7000-8000-000000000002';

/** The scope the stub principal gives every request: Live, like every principal before Test keys. */
export const defaultScope = organizationScope(DEFAULT_ORGANIZATION_ID, 'LIVE');
export const otherScope = organizationScope(OTHER_ORGANIZATION_ID, 'LIVE');
/** The default Organization in Test Mode (ADR 0011). */
export const testScope = organizationScope(DEFAULT_ORGANIZATION_ID, 'TEST');

/**
 * `resetDatabase` empties only `core_*` tables, so the default Organization
 * (created by the migration) always exists; other Organizations are inserted
 * on demand, once, with Live test Gateway Connections (or `mode`'s).
 */
export async function ensureOrganization(
  prisma: PrismaClient,
  id: string,
  name: string,
  mode: Mode = 'LIVE',
): Promise<void> {
  await prisma.organization.upsert({
    where: { id },
    update: {},
    create: { id, name },
  });
  await connectFakeGateway(prisma, mode);
}

export function ensureOtherOrganization(prisma: PrismaClient): Promise<void> {
  return ensureOrganization(
    prisma,
    OTHER_ORGANIZATION_ID,
    'Other Organization',
  );
}

/** A fresh Organization with its own id (for tests that want many). */
export async function createOrganization(
  prisma: PrismaClient,
  name = 'Test Organization',
): Promise<string> {
  const id = randomUUID();
  await ensureOrganization(prisma, id, name);
  return id;
}

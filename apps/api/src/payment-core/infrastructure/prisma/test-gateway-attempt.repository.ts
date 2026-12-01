import { validate as isUuid } from 'uuid';
import type { TestGatewayAttempt } from '../../../generated/prisma/client.js';
import type { TestGatewayAttemptRepository } from '../../domain/repositories/repositories.js';
import {
  scopeOfRow,
  type OrganizationScope,
  type ReadScope,
} from '../../domain/value-objects/organization-scope.js';
import type {
  NormalizedStatus,
  TestGatewayEntry,
  TestGatewayOpening,
  TestGatewayOutcomeRecord,
} from '../../port/index.js';
import type { DbContext } from './db.js';
import { scopeData, scopeWhere } from './scope.js';
import { rethrowUniqueViolation } from './unique-violation.js';
import { UniqueViolationError } from '../../domain/repositories/repositories.js';

/** The Test Gateway's records in `core_test_gateway_attempts`, one per attempt. */
export class PrismaTestGatewayAttemptRepository implements TestGatewayAttemptRepository {
  constructor(private readonly ctx: DbContext) {}

  async findAttemptScope(
    scope: ReadScope,
    attemptKey: string,
  ): Promise<OrganizationScope | null> {
    if (!isUuid(attemptKey)) return null;
    const attempt = await this.ctx.db.paymentTransaction.findFirst({
      where: { id: attemptKey, ...scopeWhere(scope) },
      select: { organizationId: true, mode: true },
    });
    return attempt ? scopeOfRow(attempt) : null;
  }

  async open(
    scope: OrganizationScope,
    opening: TestGatewayOpening,
  ): Promise<TestGatewayEntry> {
    try {
      await rethrowUniqueViolation(
        this.ctx.db.testGatewayAttempt.create({
          data: { ...scopeData(scope), ...opening },
        }),
      );
    } catch (error) {
      if (!(error instanceof UniqueViolationError)) throw error;
      // An outcome may have been recorded before the attempt was started;
      // the Amount is filled in then, never replaced.
      await this.ctx.db.testGatewayAttempt.updateMany({
        where: {
          attemptKey: opening.attemptKey,
          ...scopeWhere(scope),
          amount: null,
        },
        data: { amount: opening.amount, returnUrl: opening.returnUrl },
      });
    }
    const entry = await this.find(scope, opening.attemptKey);
    if (!entry) {
      throw new Error(
        `Test Gateway attempt ${opening.attemptKey} is in another scope`,
      );
    }
    return entry;
  }

  async find(
    scope: ReadScope,
    attemptKey: string,
  ): Promise<TestGatewayEntry | null> {
    if (!isUuid(attemptKey)) return null;
    const row = await this.ctx.db.testGatewayAttempt.findFirst({
      where: { attemptKey, ...scopeWhere(scope) },
    });
    return row ? toEntry(row) : null;
  }

  async record(
    scope: OrganizationScope,
    outcome: TestGatewayOutcomeRecord,
  ): Promise<void> {
    // A row of another scope does not match, so the create then fails.
    await this.ctx.db.testGatewayAttempt.upsert({
      where: { attemptKey: outcome.attemptKey, ...scopeWhere(scope) },
      create: { ...scopeData(scope), ...outcome },
      update: { status: outcome.status, paidAmount: outcome.paidAmount },
    });
  }
}

function toEntry(row: TestGatewayAttempt): TestGatewayEntry {
  return {
    attemptKey: row.attemptKey,
    amount: row.amount,
    returnUrl: row.returnUrl,
    status: row.status as NormalizedStatus,
    paidAmount: row.paidAmount,
  };
}

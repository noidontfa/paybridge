import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { NormalizedStatus } from '../../payment-core/port/index.js';
import {
  TestGatewayLedger,
  type TestGatewayEntry,
} from './test-gateway-ledger.js';

/** The Test Gateway's ledger in `core_test_gateway_attempts`. */
@Injectable()
export class PrismaTestGatewayLedger extends TestGatewayLedger {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  async open(entry: {
    attemptKey: string;
    amount: string;
    returnUrl: string | null;
  }): Promise<TestGatewayEntry> {
    // An outcome may have been recorded before the attempt was known; the
    // Amount is filled in then, never replaced.
    await this.prisma.$executeRaw`
      INSERT INTO core_test_gateway_attempts (attempt_key, amount, return_url, updated_at)
      VALUES (${entry.attemptKey}::uuid, ${entry.amount}, ${entry.returnUrl}, now())
      ON CONFLICT (attempt_key) DO UPDATE
        SET amount = excluded.amount, return_url = excluded.return_url, updated_at = now()
        WHERE core_test_gateway_attempts.amount IS NULL`;
    const row = await this.find(entry.attemptKey);
    if (!row)
      throw new Error(`Test Gateway attempt ${entry.attemptKey} vanished`);
    return row;
  }

  async find(attemptKey: string): Promise<TestGatewayEntry | null> {
    const row = await this.prisma.testGatewayAttempt.findUnique({
      where: { attemptKey },
    });
    return row
      ? {
          attemptKey: row.attemptKey,
          amount: row.amount,
          returnUrl: row.returnUrl,
          status: row.status as NormalizedStatus,
          paidAmount: row.paidAmount,
        }
      : null;
  }

  async record(outcome: {
    attemptKey: string;
    status: NormalizedStatus;
    paidAmount: string | null;
  }): Promise<void> {
    await this.prisma.testGatewayAttempt.upsert({
      where: { attemptKey: outcome.attemptKey },
      create: outcome,
      update: { status: outcome.status, paidAmount: outcome.paidAmount },
    });
  }
}

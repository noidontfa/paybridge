import type { Provider } from '@nestjs/common';
import type { PrismaClient } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { CoreTestGatewayLedger } from '../../application/test-gateway-ledger.js';
import { TestGatewayLedger } from '../../port/index.js';
import { PrismaTransactionRunner } from './transaction-runner.js';

/** The `TestGatewayLedger` port, backed by Core's own repositories. */
export const testGatewayLedgerProvider: Provider = {
  provide: TestGatewayLedger,
  inject: [PrismaService],
  useFactory: (prisma: PrismaClient) =>
    new CoreTestGatewayLedger(new PrismaTransactionRunner(prisma)),
};

import { Module } from '@nestjs/common';
import { testGatewayLedgerProvider } from './infrastructure/prisma/test-gateway-ledger.provider.js';
import { TestGatewayLedger } from './port/index.js';

/**
 * Provides the `TestGatewayLedger` port to the Gateway Plugin composition
 * root: Payment Core stores the Test Gateway's records, the plugin only
 * calls the port. Needs `PrismaModule` (global). Kept apart from
 * `PaymentCoreModule`, which itself needs the plugins.
 */
@Module({
  providers: [testGatewayLedgerProvider],
  exports: [TestGatewayLedger],
})
export class TestGatewayLedgerModule {}

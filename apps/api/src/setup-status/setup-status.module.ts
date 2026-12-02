import { Module } from '@nestjs/common';
import { CheckoutModule } from '../checkout/port/index.js';
import { IdentityModule } from '../identity/port/index.js';
import { PaymentCoreModule } from '../payment-core/port/test-gateway-status.js';
import { WebhooksModule } from '../webhooks/port/index.js';
import { ReadSetupStatus } from './application/read-setup-status.js';
import { AgentSetupStatusController } from './infrastructure/http/agent-setup-status.controller.js';

/**
 * The setup status an Agent key reads. It spans every module and owns no
 * table: it reaches each only through its `port/` folder (ADR 0010).
 */
@Module({
  imports: [PaymentCoreModule, IdentityModule, CheckoutModule, WebhooksModule],
  controllers: [AgentSetupStatusController],
  providers: [ReadSetupStatus],
})
export class SetupStatusModule {}

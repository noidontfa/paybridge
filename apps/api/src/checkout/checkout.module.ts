import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveCheckoutAppUrl, type Env } from '../config/env.schema.js';
import { IdentityModule } from '../identity/port/index.js';
import { CopyToLive } from './application/use-cases/copy-to-live.js';
import {
  ListPricingPlans,
  ListPricingTables,
} from './application/use-cases/list-pricing.js';
import { ManagePricingPlans } from './application/use-cases/pricing-plans.js';
import { LiveGateways } from './domain/services/live-gateways.js';
import { CoreLiveGateways } from './infrastructure/references/core-live-gateways.js';
import { TransactionRunner } from './domain/repositories/transaction-runner.js';
import { CheckoutSettings } from './domain/services/checkout-settings.js';
import { CheckoutClock, SystemCheckoutClock } from './domain/services/clock.js';
import {
  PricingPlanPayments,
  PricingTablesOfPlan,
} from './domain/services/pricing-plan-references.js';
import { AgentCheckoutSnippetController } from './infrastructure/http/agent-checkout-snippet.controller.js';
import { AgentPricingPlansController } from './infrastructure/http/agent-pricing-plans.controller.js';
import { AgentPricingTablesController } from './infrastructure/http/agent-pricing-tables.controller.js';
import { PricingPlansController } from './infrastructure/http/pricing-plans.controller.js';
import { PrismaTransactionRunner } from './infrastructure/prisma/transaction-runner.js';
import { PaymentCoreModule } from '../payment-core/port/payments.js';
import { checkoutPaymentsProviders } from './infrastructure/checkout-payments.providers.js';
import { CheckoutFrameController } from './infrastructure/http/checkout-frame.controller.js';
import { CheckoutPaymentsController } from './infrastructure/http/checkout-payments.controller.js';
import { CorePricingPlanPayments } from './infrastructure/references/core-pricing-plan-payments.js';
import {
  ManagePricingTables,
  PricingTablesIncludingPlan,
  ShowPricingTable,
} from './application/use-cases/pricing-tables.js';
import { PricingTablesController } from './infrastructure/http/pricing-tables.controller.js';
import { CheckoutPricingTablesController } from './infrastructure/http/checkout-pricing-tables.controller.js';

/**
 * Checkout: Pricing Plans, Pricing Tables and the public checkout endpoints,
 * in `chk_` tables. It reaches Payment Core and identity only through their
 * `port/` folders. Needs the global `PrismaModule`.
 */
@Module({
  imports: [PaymentCoreModule, IdentityModule],
  controllers: [
    PricingPlansController,
    AgentPricingPlansController,
    PricingTablesController,
    AgentPricingTablesController,
    AgentCheckoutSnippetController,
    CheckoutPricingTablesController,
    CheckoutPaymentsController,
    CheckoutFrameController,
  ],
  providers: [
    { provide: TransactionRunner, useClass: PrismaTransactionRunner },
    { provide: CheckoutClock, useClass: SystemCheckoutClock },
    {
      provide: CheckoutSettings,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): CheckoutSettings => ({
        allowInsecureUrls:
          config.get('NODE_ENV', { infer: true }) === 'development',
        checkoutAppUrl: resolveCheckoutAppUrl({
          NODE_ENV: config.get('NODE_ENV', { infer: true }),
          CHECKOUT_APP_ORIGINS: config.get('CHECKOUT_APP_ORIGINS', {
            infer: true,
          }),
        }),
      }),
    },
    { provide: PricingPlanPayments, useClass: CorePricingPlanPayments },
    { provide: PricingTablesOfPlan, useClass: PricingTablesIncludingPlan },
    { provide: LiveGateways, useClass: CoreLiveGateways },
    ManagePricingPlans,
    ManagePricingTables,
    CopyToLive,
    ShowPricingTable,
    ListPricingPlans,
    ListPricingTables,
    ...checkoutPaymentsProviders,
  ],
  exports: [ListPricingPlans, ListPricingTables, ShowPricingTable],
})
export class CheckoutModule {}

import { Get, Inject } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
} from '../../../identity/port/index.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { ManagePricingPlans } from '../../application/use-cases/pricing-plans.js';
import { MapCheckoutErrors } from './checkout-errors.js';
import { pricingPlanView } from './pricing-plans.controller.js';

/** Pricing Plans for a tool using an Agent key, in Test Mode (ADR 0013). */
@AgentController('pricing-plans')
@MapCheckoutErrors()
export class AgentPricingPlansController {
  constructor(
    @Inject(ManagePricingPlans) private readonly plans: ManagePricingPlans,
  ) {}

  @Get()
  @AgentEndpoint('pricing:view')
  @ApiOperation({ summary: "List the Organization's Test Pricing Plans" })
  async list(@CurrentScope() scope: OrganizationScope) {
    const items = await this.plans.list(scope);
    return { items: items.map(pricingPlanView) };
  }
}

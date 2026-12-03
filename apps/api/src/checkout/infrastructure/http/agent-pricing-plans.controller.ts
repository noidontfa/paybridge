import {
  Body,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { CurrentScope } from '../../../common/principal/caller.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import type { AgentActor } from '../../../common/principal/actor.js';
import {
  AgentController,
  AgentEndpoint,
  CurrentAgent,
} from '../../../identity/port/index.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { ManagePricingPlans } from '../../application/use-cases/pricing-plans.js';
import { MapCheckoutErrors } from './checkout-errors.js';
import {
  planSchema,
  agentPricingPlanDetailView,
  agentPricingPlanView,
  type PlanBody,
} from './pricing-plans.controller.js';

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
    return { items: items.map(agentPricingPlanView) };
  }

  @Post()
  @AgentEndpoint('pricing:manage')
  @ApiOperation({ summary: 'Create a Test Pricing Plan' })
  async create(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Body(new ZodValidationPipe(planSchema)) body: PlanBody,
  ) {
    return agentPricingPlanView(await this.plans.create(scope, body, agent));
  }

  @Post(':id')
  @HttpCode(HttpStatus.OK)
  @AgentEndpoint('pricing:manage')
  @ApiOperation({
    summary:
      'Replace every field of a Test Pricing Plan; a field left out takes its default',
  })
  async update(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(planSchema)) body: PlanBody,
  ) {
    return agentPricingPlanView(
      await this.plans.update(scope, id, body, agent),
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @AgentEndpoint('pricing:manage')
  @ApiOperation({
    summary:
      'Archive a Test Pricing Plan; returns the Pricing Tables that still show it',
  })
  async archive(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return agentPricingPlanDetailView(
      await this.plans.archive(scope, id, agent),
    );
  }
}

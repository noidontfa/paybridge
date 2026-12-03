import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  RequirePermission,
  RequireSensitivePermission,
} from '../../../common/principal/access-policy.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { INTERNAL_PREFIX } from '../../../constants.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { CopyToLive } from '../../application/use-cases/copy-to-live.js';
import {
  ManagePricingPlans,
  type PricingPlanDetail,
} from '../../application/use-cases/pricing-plans.js';
import type { PricingPlan, Actor } from '../../domain/entities/pricing-plan.js';
import { MapCheckoutErrors } from './checkout-errors.js';
import { editorView } from './editor-view.js';
import {
  CurrentActor,
  CurrentScope,
} from '../../../common/principal/caller.js';

// Shapes only; the Pricing Plan rules (lengths, Amount, URLs, Payment Expiry)
// are checked by the domain so every caller gets the same answers.
export const planSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  features: z
    .array(z.object({ text: z.string(), included: z.boolean() }))
    .max(100)
    .optional(),
  amount: z.string(),
  allowedGatewayIds: z.array(z.string()).max(100).optional(),
  successUrl: z.string().nullable().optional(),
  cancelUrl: z.string().nullable().optional(),
  expiryMinutes: z.number().optional(),
});
export type PlanBody = z.output<typeof planSchema>;

/** A Pricing Plan as an agent reads it: no User who made or changed it. */
export const agentPricingPlanView = (plan: PricingPlan) => ({
  id: plan.id,
  name: plan.name,
  description: plan.description,
  features: plan.features,
  amount: plan.amount,
  currency: plan.currency,
  allowedGatewayIds: plan.allowedGatewayIds,
  successUrl: plan.successUrl,
  cancelUrl: plan.cancelUrl,
  expiryMinutes: plan.expiryMinutes,
  status: plan.status,
  createdAt: plan.createdAt,
  updatedAt: plan.updatedAt,
});

/** A Pricing Plan as the Console reads it. */
export const pricingPlanView = (plan: PricingPlan) => ({
  ...agentPricingPlanView(plan),
  updatedBy: editorView(plan.updatedBy),
});

/** A Pricing Plan with the Pricing Tables that show it, for an agent. */
export const agentPricingPlanDetailView = ({
  plan,
  pricingTables,
}: PricingPlanDetail) => ({
  ...agentPricingPlanView(plan),
  pricingTables,
});

/** A Pricing Plan with the Pricing Tables that show it, for the Console. */
export const pricingPlanDetailView = ({
  plan,
  pricingTables,
}: PricingPlanDetail) => ({
  ...pricingPlanView(plan),
  pricingTables,
});

/**
 * Pricing Plan management. Operators may read; every write is sensitive
 * (re-checked in the database, ADR 0008) and needs `pricing:manage`. Edits
 * are POSTs, so the Console's BFF needs no new methods.
 */
@ApiTags('internal')
@MapCheckoutErrors()
@Controller(`${INTERNAL_PREFIX}/pricing-plans`)
export class PricingPlansController {
  constructor(
    @Inject(ManagePricingPlans) private readonly plans: ManagePricingPlans,
    @Inject(CopyToLive) private readonly copy: CopyToLive,
  ) {}

  @Get()
  @RequirePermission('pricing:view')
  @ApiOperation({ summary: "List the Organization's Pricing Plans" })
  async list(@CurrentScope() scope: OrganizationScope) {
    const items = await this.plans.list(scope);
    return { items: items.map(pricingPlanView) };
  }

  @Get(':id')
  @RequirePermission('pricing:view')
  @ApiOperation({
    summary: 'One Pricing Plan, with the Pricing Tables that show it',
  })
  async get(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return pricingPlanDetailView(await this.plans.get(scope, id));
  }

  @Post()
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({ summary: 'Create a Pricing Plan' })
  async create(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Body(new ZodValidationPipe(planSchema)) body: PlanBody,
  ) {
    return pricingPlanView(await this.plans.create(scope, body, editor));
  }

  @Post(':id')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({ summary: 'Replace every field of a Pricing Plan' })
  async update(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(planSchema)) body: PlanBody,
  ) {
    return pricingPlanView(await this.plans.update(scope, id, body, editor));
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({
    summary:
      'Archive a Pricing Plan; returns the Pricing Tables that still show it',
  })
  async archive(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return pricingPlanDetailView(await this.plans.archive(scope, id, editor));
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({ summary: 'Restore an archived Pricing Plan' })
  async restore(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return pricingPlanDetailView(await this.plans.restore(scope, id, editor));
  }

  @Post(':id/copy-to-live')
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({
    summary:
      'Copy a Test Pricing Plan into Live, without PaymentGateways that cannot run in Live',
  })
  async copyToLive(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return pricingPlanView(await this.copy.plan(scope, id, editor));
  }

  @Delete(':id')
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({
    summary: 'Delete a Pricing Plan that no Payment references',
  })
  async delete(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.plans.delete(scope, id);
    return { deleted: true };
  }
}

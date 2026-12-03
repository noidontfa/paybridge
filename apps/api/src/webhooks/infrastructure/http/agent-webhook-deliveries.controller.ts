import { Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { MapErrors } from '../../../common/http/map-errors.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
} from '../../../identity/port/index.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { ReadWebhookDeliveries } from '../../application/use-cases/webhook-deliveries.js';
import {
  agentDetailView,
  listItemView,
  type ListQuery,
  listQuerySchema,
} from './webhook-deliveries.controller.js';
import { WEBHOOK_ERROR_RULES } from './webhook-errors.js';

/**
 * Webhook deliveries for a tool using an Agent key, in Test Mode, to read only:
 * resending one needs its own Permission, which no Agent key holds (ADR 0013).
 */
@AgentController('webhook-deliveries')
@MapErrors(WEBHOOK_ERROR_RULES)
export class AgentWebhookDeliveriesController {
  constructor(
    @Inject(ReadWebhookDeliveries)
    private readonly deliveries: ReadWebhookDeliveries,
  ) {}

  @Get()
  @AgentEndpoint('webhook-deliveries:view')
  @ApiOperation({
    summary: "List the Organization's Test Webhook deliveries, newest first",
    description:
      'Filters: endpointId, status, kind, paymentId. Keyset paging with an opaque cursor; limit 1 to 100 (default 20).',
  })
  async list(
    @CurrentScope() scope: OrganizationScope,
    @Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery,
  ) {
    const page = await this.deliveries.list(scope, query);
    return { items: page.items.map(listItemView), nextCursor: page.nextCursor };
  }

  @Get(':id')
  @AgentEndpoint('webhook-deliveries:view')
  @ApiOperation({ summary: 'One Test Webhook delivery with every attempt' })
  async get(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return agentDetailView(await this.deliveries.get(scope, id));
  }
}

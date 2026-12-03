import {
  Body,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { MapErrors } from '../../../common/http/map-errors.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import type { AgentActor } from '../../../common/principal/actor.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
  CurrentAgent,
} from '../../../identity/port/index.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { ListWebhookEndpointsWithHealth } from '../../application/use-cases/webhook-endpoint-health.js';
import { ManageWebhookEndpoints } from '../../application/use-cases/webhook-endpoints.js';
import { WEBHOOK_ERROR_RULES } from './webhook-errors.js';
import {
  agentWebhookEndpointView,
  webhookEndpointSchema,
  type WebhookEndpointBody,
} from './webhook-endpoints.controller.js';

/**
 * Webhook Endpoints for a tool using an Agent key, in Test Mode (ADR 0013):
 * create, list and delete. Changing, enabling, disabling, rolling a secret and
 * sending a test event are not offered to agents.
 */
@AgentController('webhook-endpoints')
@MapErrors(WEBHOOK_ERROR_RULES)
export class AgentWebhookEndpointsController {
  constructor(
    @Inject(ManageWebhookEndpoints)
    private readonly endpoints: ManageWebhookEndpoints,
    @Inject(ListWebhookEndpointsWithHealth)
    private readonly withHealth: ListWebhookEndpointsWithHealth,
  ) {}

  @Post()
  @AgentEndpoint('webhook-endpoints:manage')
  @ApiOperation({
    summary:
      'Register a Test Webhook Endpoint; the signing secret is returned only in this response',
  })
  async create(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Body(new ZodValidationPipe(webhookEndpointSchema))
    body: WebhookEndpointBody,
  ) {
    const { endpoint, secret } = await this.endpoints.create(
      scope,
      body,
      agent,
    );
    return { ...agentWebhookEndpointView(endpoint), secret };
  }

  @Get()
  @AgentEndpoint('webhook-endpoints:manage')
  @ApiOperation({
    summary:
      "List the Organization's Test Webhook Endpoints (never the secret), each marked failing when its latest attempts all failed",
  })
  async list(@CurrentScope() scope: OrganizationScope) {
    const items = await this.withHealth.execute(scope);
    return {
      items: items.map(({ endpoint, failing }) => ({
        ...agentWebhookEndpointView(endpoint),
        failing,
      })),
    };
  }

  @Delete(':id')
  @AgentEndpoint('webhook-endpoints:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a Test Webhook Endpoint; it gets no more deliveries',
  })
  async remove(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.endpoints.delete(scope, id, agent);
  }
}

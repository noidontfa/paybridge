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
import type { OrganizationScope } from '../../../common/organization-scope.js';
import { MapErrors } from '../../../common/http/map-errors.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import type { AgentActor } from '../../../common/principal/actor.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  CreatePublishableKey,
  ListPublishableKeys,
  RevokePublishableKey,
} from '../../application/use-cases/publishable-keys.js';
import {
  AgentController,
  AgentEndpoint,
  CurrentAgent,
} from './agent-endpoint.js';
import { PUBLISHABLE_KEY_ERROR_RULES } from './publishable-key-errors.js';
import {
  publishableKeySchema,
  agentPublishableKeyView,
  type PublishableKeyBody,
} from './publishable-keys.controller.js';

/**
 * Publishable Keys for a tool using an Agent key, in Test Mode (ADRs 0009 and
 * 0013): create, list and revoke. Changing a key's allowed origins is not
 * offered to agents.
 */
@AgentController('publishable-keys')
@MapErrors(PUBLISHABLE_KEY_ERROR_RULES)
export class AgentPublishableKeysController {
  constructor(
    @Inject(CreatePublishableKey)
    private readonly createKey: CreatePublishableKey,
    @Inject(ListPublishableKeys) private readonly listKeys: ListPublishableKeys,
    @Inject(RevokePublishableKey)
    private readonly revokeKey: RevokePublishableKey,
  ) {}

  @Post()
  @AgentEndpoint('publishable-keys:manage')
  @ApiOperation({
    summary: 'Create a Test Publishable Key with its allowed origins',
  })
  async create(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Body(new ZodValidationPipe(publishableKeySchema)) body: PublishableKeyBody,
  ) {
    return agentPublishableKeyView(
      await this.createKey.execute(scope, body, agent),
    );
  }

  @Get()
  @AgentEndpoint('publishable-keys:manage')
  @ApiOperation({ summary: "List the Organization's Test Publishable Keys" })
  async list(@CurrentScope() scope: OrganizationScope) {
    const items = await this.listKeys.execute(scope);
    return { items: items.map(agentPublishableKeyView) };
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @AgentEndpoint('publishable-keys:manage')
  @ApiOperation({
    summary: 'Revoke a Test Publishable Key; it fails on its next request',
  })
  async revoke(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.revokeKey.execute(scope, id, agent);
    return { revoked: true };
  }
}

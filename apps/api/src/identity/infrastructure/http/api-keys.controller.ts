import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { RequireSensitivePermission } from '../../../common/principal/access-policy.js';
import { actorLabel } from '../../../common/principal/actor.js';
import {
  callerOf,
  organizationScopeOf,
} from '../../../common/principal/caller.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { INTERNAL_PREFIX } from '../../../constants.js';
import {
  CreateApiKey,
  ListApiKeys,
  RevokeApiKey,
} from '../../application/use-cases/api-keys.js';
import {
  AgentKeyModeError,
  API_KEY_KINDS,
  ApiKeyNotFoundError,
  InvalidApiKeyLabelError,
  type ApiKey,
  type ApiKeyCreator,
} from '../../domain/entities/api-key.js';
import { AGENT_KEY_PERMISSIONS } from '../../domain/permissions.js';

/** No Mode here: a key is created in the Mode the Console shows. */
const createSchema = z.object({
  label: z.string().max(1000),
  kind: z.enum(API_KEY_KINDS).default('PAYMENTS'),
});
type CreateBody = z.output<typeof createSchema>;

/** A Super Admin acts for the platform: their name is not shown. */
const creatorView = ({ userId, role, name }: ApiKeyCreator) => {
  const platform = actorLabel({ role });
  return {
    userId,
    role,
    name: platform ? null : name || null,
    label: platform ?? (name || null),
  };
};

const view = (key: ApiKey) => ({
  id: key.id,
  label: key.label,
  kind: key.kind,
  prefix: key.prefix,
  createdBy: key.createdBy ? creatorView(key.createdBy) : null,
  createdAt: key.createdAt,
  lastUsedAt: key.lastUsedAt,
  expiresAt: key.expiresAt,
  revokedAt: key.revokedAt,
});

/**
 * API Key management. Creating and revoking are sensitive writes: the
 * caller is re-checked in the database (ADR 0008). Listing is a read, but it
 * is gated by the same Permission, so an Operator cannot even see the keys.
 */
@ApiTags('internal')
@RequireSensitivePermission('api-keys:manage')
@Controller(`${INTERNAL_PREFIX}/api-keys`)
export class ApiKeysController {
  constructor(
    @Inject(CreateApiKey) private readonly createKey: CreateApiKey,
    @Inject(ListApiKeys) private readonly listKeys: ListApiKeys,
    @Inject(RevokeApiKey) private readonly revokeKey: RevokeApiKey,
  ) {}

  @Post()
  @ApiOperation({
    summary:
      'Create an API Key; the full key is returned only in this response',
  })
  async create(
    @Req() request: Record<string, unknown>,
    @Body(new ZodValidationPipe(createSchema)) body: CreateBody,
  ) {
    const { scope, actor } = callerOf(request);
    try {
      const { apiKey, key } = await this.createKey.execute(scope, body, actor);
      return { ...view(apiKey), key };
    } catch (error) {
      if (error instanceof InvalidApiKeyLabelError) {
        throw new BadRequestException({
          message: error.message,
          code: 'INVALID_API_KEY_LABEL',
        });
      }
      if (error instanceof AgentKeyModeError) {
        throw new UnprocessableEntityException({
          message: error.message,
          code: 'AGENT_KEY_TEST_MODE_ONLY',
        });
      }
      throw error;
    }
  }

  @Get()
  @ApiOperation({ summary: "List the Organization's API Keys (never the key)" })
  async list(@Req() request: Record<string, unknown>) {
    const items = await this.listKeys.execute(organizationScopeOf(request));
    return { items: items.map(view) };
  }

  @Get('agent-permissions')
  @ApiOperation({
    summary: 'The fixed list of Permissions every Agent key has',
  })
  agentPermissions() {
    return { permissions: AGENT_KEY_PERMISSIONS };
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke an API Key; it fails on its next request' })
  async revoke(
    @Req() request: Record<string, unknown>,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    try {
      await this.revokeKey.execute(organizationScopeOf(request), id);
    } catch (error) {
      if (error instanceof ApiKeyNotFoundError) {
        throw new NotFoundException({
          message: error.message,
          code: 'API_KEY_NOT_FOUND',
        });
      }
      throw error;
    }
    return { revoked: true };
  }
}

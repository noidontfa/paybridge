import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  RequirePermission,
  RequireSensitivePermission,
} from '../../../common/principal/access-policy.js';
import { MapErrors } from '../../../common/http/map-errors.js';
import {
  actorLabel,
  userBehind,
  type Actor,
} from '../../../common/principal/actor.js';
import type { OrganizationScope } from '../../../common/organization-scope.js';
import { callerOf } from '../../../common/principal/caller.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { INTERNAL_PREFIX } from '../../../constants.js';
import {
  CreatePublishableKey,
  ListPublishableKeys,
  RevokePublishableKey,
  SetPublishableKeyOrigins,
} from '../../application/use-cases/publishable-keys.js';
import type { PublishableKey } from '../../domain/entities/publishable-key.js';
import { PUBLISHABLE_KEY_ERROR_RULES } from './publishable-key-errors.js';

const origins = z.array(z.string().max(1000)).max(100);
export const publishableKeySchema = z.object({
  label: z.string().max(1000),
  allowedOrigins: origins,
});
export type PublishableKeyBody = z.output<typeof publishableKeySchema>;
const originsSchema = z.object({ allowedOrigins: origins });
type OriginsBody = z.output<typeof originsSchema>;

/** How the Console names a writer; a Super Admin acts for the platform. */
const writerView = (writer: Actor | null) => {
  const user = writer && userBehind(writer);
  return {
    name: user?.name || null,
    role: user?.role ?? null,
    label: writer ? (actorLabel(writer) ?? (user?.name || null)) : null,
  };
};

/** A Publishable Key as an agent reads it: no User who made or changed it. */
export const agentPublishableKeyView = (key: PublishableKey) => ({
  id: key.id,
  label: key.label,
  key: key.key,
  allowedOrigins: key.allowedOrigins,
  createdAt: key.createdAt,
  updatedAt: key.updatedAt,
  revokedAt: key.revokedAt,
});

/** A Publishable Key as the Console reads it. */
export const publishableKeyView = (key: PublishableKey) => ({
  ...agentPublishableKeyView(key),
  createdBy: writerView(key.createdBy),
  updatedBy: writerView(key.updatedBy),
});

/** The Organization and Mode the caller works in: one is always required. */
const scopeOf = (request: Record<string, unknown>): OrganizationScope =>
  callerOf(request).scope;

/** The signed-in writer; a sensitive write has re-read their name. */
const writerOf = (request: Record<string, unknown>): Actor =>
  callerOf(request).actor;

/**
 * Publishable Key management (ADR 0009). Creating, editing and revoking are
 * sensitive writes: the caller is re-checked in the database (ADR 0008). The
 * key is not secret, so listing shows it in full.
 */
@ApiTags('internal')
@MapErrors(PUBLISHABLE_KEY_ERROR_RULES)
@Controller(`${INTERNAL_PREFIX}/publishable-keys`)
export class PublishableKeysController {
  constructor(
    @Inject(CreatePublishableKey)
    private readonly createKey: CreatePublishableKey,
    @Inject(ListPublishableKeys) private readonly listKeys: ListPublishableKeys,
    @Inject(SetPublishableKeyOrigins)
    private readonly setOrigins: SetPublishableKeyOrigins,
    @Inject(RevokePublishableKey)
    private readonly revokeKey: RevokePublishableKey,
  ) {}

  @Post()
  @RequireSensitivePermission('publishable-keys:manage')
  @ApiOperation({
    summary: 'Create a Publishable Key with its allowed origins',
  })
  async create(
    @Req() request: Record<string, unknown>,
    @Body(new ZodValidationPipe(publishableKeySchema))
    body: PublishableKeyBody,
  ) {
    const scope = scopeOf(request);
    return publishableKeyView(
      await this.createKey.execute(scope, body, writerOf(request)),
    );
  }

  @Get()
  @RequirePermission('publishable-keys:manage')
  @ApiOperation({ summary: "List the Organization's Publishable Keys" })
  async list(@Req() request: Record<string, unknown>) {
    const items = await this.listKeys.execute(scopeOf(request));
    return { items: items.map(publishableKeyView) };
  }

  @Post(':id/allowed-origins')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('publishable-keys:manage')
  @ApiOperation({ summary: "Replace a Publishable Key's allowed origins" })
  async setAllowedOrigins(
    @Req() request: Record<string, unknown>,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(originsSchema)) body: OriginsBody,
  ) {
    const scope = scopeOf(request);
    return publishableKeyView(
      await this.setOrigins.execute(
        scope,
        id,
        body.allowedOrigins,
        writerOf(request),
      ),
    );
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('publishable-keys:manage')
  @ApiOperation({
    summary: 'Revoke a Publishable Key; it fails on its next request',
  })
  async revoke(
    @Req() request: Record<string, unknown>,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    const scope = scopeOf(request);
    await this.revokeKey.execute(scope, id, writerOf(request));
    return { revoked: true };
  }
}

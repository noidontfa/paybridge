import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  RequirePermission,
  RequireSensitivePermission,
} from '../../../common/principal/access-policy.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { INTERNAL_PREFIX } from '../../../constants.js';
import {
  optionalParam,
  pagingShape,
} from '../../../payment-core/port/console-lists.js';
import type { ReadScope } from '../../../payment-core/port/organization-scope.js';
import {
  ReadWebhookDeliveries,
  SendWebhooksByHand,
  webhookDeliveriesCursor,
} from '../../application/use-cases/webhook-deliveries.js';
import { DELIVERY_KINDS } from '../../domain/entities/test-event.js';
import type {
  WebhookDeliveryDetailRow,
  WebhookDeliveryListRow,
} from '../../domain/repositories/webhook-deliveries-read.repository.js';
import { MapErrors } from '../../../common/http/map-errors.js';
import { actorLabel } from '../../../common/principal/actor.js';
import { callerOf, readScopeOf } from '../../../common/principal/caller.js';
import { WEBHOOK_ERROR_RULES } from './webhook-errors.js';

export const listQuerySchema = z
  .object({
    ...pagingShape,
    endpointId: optionalParam(z.uuid()),
    status: optionalParam(z.enum(['PENDING', 'SUCCEEDED', 'FAILED'])),
    kind: optionalParam(z.enum(DELIVERY_KINDS)),
    paymentId: optionalParam(z.uuid()),
  })
  .transform((query, ctx) => {
    const after = webhookDeliveriesCursor.parse(ctx, query.cursor);
    if (after === null) return z.NEVER;
    return {
      limit: query.limit,
      after,
      filters: {
        endpointId: query.endpointId,
        status: query.status,
        kind: query.kind,
        paymentId: query.paymentId,
      },
    };
  });
export type ListQuery = z.output<typeof listQuerySchema>;

/** The Console's `webhookDeliveryListItemSchema`. */
export const listItemView = (row: WebhookDeliveryListRow) => ({
  id: row.id,
  endpoint: row.endpoint,
  eventId: row.eventId,
  eventKind: row.eventKind,
  paymentId: row.paymentId,
  status: row.status,
  attempts: row.attempts,
  lastAttemptAt: row.lastAttemptAt?.toISOString() ?? null,
  lastHttpStatus: row.lastHttpStatus,
  createdAt: row.createdAt.toISOString(),
});

type AttemptRow = WebhookDeliveryDetailRow['history'][number];

/** One attempt as an agent reads it: not the User who asked for it. */
const agentAttemptView = (attempt: AttemptRow) => ({
  id: attempt.id,
  attemptedAt: attempt.attemptedAt.toISOString(),
  succeeded: attempt.succeeded,
  httpStatus: attempt.httpStatus,
  durationMs: attempt.durationMs,
  responseBody: attempt.responseBody,
  error: attempt.error,
});

const attemptView = (attempt: AttemptRow) => ({
  ...agentAttemptView(attempt),
  triggeredBy: attempt.triggeredBy && {
    name: attempt.triggeredBy.name,
    role: attempt.triggeredBy.role,
    label: actorLabel(attempt.triggeredBy),
  },
});

function deliveryView<A>(
  row: WebhookDeliveryDetailRow,
  attempt: (row: AttemptRow) => A,
) {
  return {
    ...listItemView(row),
    eventCreatedAt: row.eventCreatedAt.toISOString(),
    history: row.history.map(attempt),
  };
}

/** A delivery with its attempts, as an agent reads it. */
export const agentDetailView = (row: WebhookDeliveryDetailRow) =>
  deliveryView(row, agentAttemptView);

/** The Console's `webhookDeliveryDetailSchema`. */
export const detailView = (row: WebhookDeliveryDetailRow) =>
  deliveryView(row, attemptView);

/**
 * Each Payment Event delivered (or tried) to the Organization's Webhook
 * Endpoints, for Operators and Admins. A resend is a sensitive write
 * (ADR 0008) recorded with the User on the new attempt.
 */
@ApiTags('internal')
@RequirePermission('webhook-deliveries:view')
@MapErrors(WEBHOOK_ERROR_RULES)
@Controller(`${INTERNAL_PREFIX}/webhook-deliveries`)
export class WebhookDeliveriesController {
  constructor(
    @Inject(ReadWebhookDeliveries)
    private readonly deliveries: ReadWebhookDeliveries,
    @Inject(SendWebhooksByHand) private readonly send: SendWebhooksByHand,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List Webhook deliveries, newest first',
    description:
      'Filters: endpointId, status, kind, paymentId. Keyset paging with an opaque cursor; limit 1 to 100 (default 20).',
  })
  async list(
    @Req() request: Record<string, unknown>,
    @Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery,
  ) {
    const page = await this.deliveries.list(readScopeOf(request), query);
    return { items: page.items.map(listItemView), nextCursor: page.nextCursor };
  }

  @Get(':id')
  @ApiOperation({ summary: 'One Webhook delivery with every attempt' })
  async get(
    @Req() request: Record<string, unknown>,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.detail(readScopeOf(request), id);
  }

  @Post(':id/resend')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('webhook-deliveries:resend')
  @ApiOperation({
    summary:
      'Send a delivery again now: a new attempt with the same event id, recorded with the User',
  })
  async resend(
    @Req() request: Record<string, unknown>,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    const { scope, actor } = callerOf(request);
    await this.send.resend(scope, id, actor);
    return this.detail(scope, id);
  }

  private async detail(scope: ReadScope, id: string) {
    return detailView(await this.deliveries.get(scope, id));
  }
}

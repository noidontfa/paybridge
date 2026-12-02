import type { Prisma } from '../../../generated/prisma/client.js';
import {
  requireParentInScope,
  scopeData,
  type OrganizationScope,
} from '../../../payment-core/port/organization-scope.js';
import type {
  DeliveryAttemptResult,
  NewWebhookDelivery,
} from '../../domain/entities/webhook-delivery.js';
import type { UserActor } from '../../domain/entities/webhook-endpoint.js';
import { ManualAttemptRepository } from '../../domain/repositories/manual-attempt.repository.js';
import type { DbContext } from './db.js';

function attemptRow(
  scope: OrganizationScope,
  deliveryId: string,
  attemptId: string,
  result: DeliveryAttemptResult,
  actor: UserActor,
): Prisma.WebhookDeliveryAttemptUncheckedCreateInput {
  return {
    id: attemptId,
    ...scopeData(scope),
    deliveryId,
    attemptedAt: result.attemptedAt,
    succeeded: result.succeeded,
    httpStatus: result.httpStatus,
    durationMs: result.durationMs,
    responseBody: result.responseBody,
    error: result.error,
    triggeredByUserId: actor.userId,
    triggeredByRole: actor.role,
    triggeredByName: actor.name,
  };
}

/** Resends and test sends, in `wh_deliveries` and `wh_delivery_attempts`. */
export class PrismaManualAttemptRepository extends ManualAttemptRepository {
  constructor(private readonly ctx: DbContext) {
    super();
  }

  async hold(
    scope: OrganizationScope,
    deliveryId: string,
    now: Date,
    staleBefore: Date,
  ): Promise<boolean> {
    // The same lock a worker's claim takes, so the two never overlap.
    const { count } = await this.ctx.db.webhookDelivery.updateMany({
      where: {
        id: deliveryId,
        ...scopeData(scope),
        OR: [{ lockedAt: null }, { lockedAt: { lt: staleBefore } }],
      },
      data: { lockedAt: now },
    });
    return count > 0;
  }

  async release(scope: OrganizationScope, deliveryId: string): Promise<void> {
    await this.ctx.db.webhookDelivery.updateMany({
      where: { id: deliveryId, ...scopeData(scope) },
      data: { lockedAt: null },
    });
  }

  async recordResend(
    scope: OrganizationScope,
    deliveryId: string,
    attemptId: string,
    result: DeliveryAttemptResult,
    actor: UserActor,
  ): Promise<boolean> {
    const { count } = await this.ctx.db.webhookDelivery.updateMany({
      where: { id: deliveryId, ...scopeData(scope) },
      data: {
        lockedAt: null,
        // Delivered: no automatic retry is due any more.
        ...(result.succeeded && { status: 'SUCCEEDED', nextAttemptAt: null }),
      },
    });
    if (count === 0) return false;
    await this.ctx.db.webhookDeliveryAttempt.create({
      data: attemptRow(scope, deliveryId, attemptId, result, actor),
    });
    return true;
  }

  async recordTestSend(
    scope: OrganizationScope,
    delivery: NewWebhookDelivery,
    attemptId: string,
    result: DeliveryAttemptResult,
    actor: UserActor,
  ): Promise<void> {
    const endpoint = await this.ctx.db.webhookEndpoint.findFirst({
      where: { id: delivery.endpointId, ...scopeData(scope) },
      select: { id: true },
    });
    requireParentInScope(endpoint, 'test delivery', 'Webhook Endpoint');
    await this.ctx.db.webhookDelivery.create({
      data: {
        id: delivery.id,
        ...scopeData(scope),
        endpointId: delivery.endpointId,
        eventId: delivery.eventId,
        eventKind: delivery.eventKind,
        eventCreatedAt: delivery.eventCreatedAt,
        paymentId: delivery.paymentId,
        payload: (delivery.data ?? null) as Prisma.InputJsonValue,
        status: result.succeeded ? 'SUCCEEDED' : 'FAILED',
        attempts: 1,
      },
    });
    await this.ctx.db.webhookDeliveryAttempt.create({
      data: attemptRow(scope, delivery.id, attemptId, result, actor),
    });
  }
}

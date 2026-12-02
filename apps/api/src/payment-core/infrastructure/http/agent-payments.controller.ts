import { Get, Inject, NotFoundException, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../common/filters/error-response.dto.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
} from '../../../identity/port/index.js';
import { GetPaymentDetail } from '../../application/use-cases/console/get-payment-detail.js';
import { ListPayments } from '../../application/use-cases/console/list-payments.js';
import type { PaymentDetailRow } from '../../domain/repositories/console-read/payment-detail-read.repository.js';
import type { OrganizationScope } from '../../domain/value-objects/organization-scope.js';
import { paymentListItemView } from './console/payments-list.controller.js';
import {
  type PaymentsListQuery,
  paymentsListQuerySchema,
} from './console/payments-list.query.js';

/**
 * A Payment as an agent reads it. Every field is named here, so nothing a
 * PaymentGateway handed back reaches an agent. Left out are the NextAction
 * (client secrets, a Gateway Connection's keys, signed URLs), the Provider
 * Reference, and each status change's actor and free-text reason, which can
 * repeat a gateway's error message.
 */
const agentPaymentView = (p: PaymentDetailRow) => ({
  id: p.id,
  upstreamReference: p.upstreamReference,
  amount: p.amount,
  currency: p.currency,
  status: p.status,
  expiresAt: p.expiresAt.toISOString(),
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
  checkoutOrigin: p.checkoutOrigin,
  attempts: p.attempts.map((a) => ({
    id: a.id,
    gatewayId: a.gatewayId,
    status: a.status,
    reviewReason: a.reviewReason ?? undefined,
    reviewOpenedAt: a.reviewOpenedAt?.toISOString(),
    refundRequired: a.refundRequired,
    providerReportedAmount: a.providerReportedAmount ?? undefined,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    transitions: a.transitions.map((t) => ({
      fromStatus: t.fromStatus,
      toStatus: t.toStatus,
      trigger: t.trigger,
      createdAt: t.createdAt.toISOString(),
    })),
  })),
  // Core writes these payloads; they are what Webhook Endpoints are sent.
  events: p.events.map((e) => ({
    id: e.id,
    type: e.type,
    paymentId: e.paymentId,
    payload: e.payload,
    createdAt: e.createdAt.toISOString(),
    publishedAt: e.publishedAt?.toISOString() ?? null,
  })),
});

/** Payments for a tool using an Agent key, in Test Mode, to read only (ADR 0013). */
@AgentController('payments')
export class AgentPaymentsController {
  constructor(
    @Inject(ListPayments) private readonly listPayments: ListPayments,
    @Inject(GetPaymentDetail) private readonly getPayment: GetPaymentDetail,
  ) {}

  @Get()
  @AgentEndpoint('payments:view')
  @ApiOperation({
    summary: "List the Organization's Test Payments",
    description:
      'Filters: status, gatewayId (any attempt), pricingPlanId, q (Payment id or Upstream Reference), createdFrom, createdTo (YYYY-MM-DD, UTC). Sort: createdAt or amount, asc or desc. Keyset paging with an opaque cursor; limit 1 to 100 (default 20).',
  })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async list(
    @CurrentScope() scope: OrganizationScope,
    @Query(new ZodValidationPipe(paymentsListQuerySchema))
    query: PaymentsListQuery,
  ) {
    const page = await this.listPayments.execute(scope, query);
    return {
      items: page.items.map(paymentListItemView),
      nextCursor: page.nextCursor,
    };
  }

  @Get(':id')
  @AgentEndpoint('payments:view')
  @ApiOperation({
    summary:
      'A Test Payment with its attempts, their status history and its Payment Events',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async detail(
    @CurrentScope() scope: OrganizationScope,
    @Param('id') id: string,
  ) {
    const payment = await this.getPayment.execute(scope, id);
    if (!payment) throw new NotFoundException(`Payment "${id}" not found`);
    return agentPaymentView(payment);
  }
}

import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../common/filters/error-response.dto.js';
import { ZodValidationPipe } from '../../../../common/pipes/zod-validation.pipe.js';
import { CurrentReadScope } from '../../../../common/principal/caller.js';
import type { ReadScope } from '../../../domain/value-objects/organization-scope.js';
import { RequirePermission } from '../../../../common/principal/access-policy.js';
import { INTERNAL_PREFIX } from '../../../../constants.js';
import { ListPayments } from '../../../application/use-cases/console/list-payments.js';
import {
  type PaymentsListQuery,
  paymentsListQuerySchema,
} from './payments-list.query.js';
import type { PaymentListRow } from '../../../domain/repositories/console-read/payments-read.repository.js';

/** An item of the Console's `paymentListSchema`. */
export const paymentListItemView = (row: PaymentListRow) => ({
  id: row.id,
  upstreamReference: row.upstreamReference,
  amount: row.amount,
  currency: row.currency,
  status: row.status,
  expiresAt: row.expiresAt.toISOString(),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  latestTransaction: row.latestTransaction,
});

/**
 * Operator endpoint (no authentication in Phase 1; keep `/internal` off the
 * public ingress). The response shape is the Console's `paymentListSchema`.
 */
@ApiTags('internal')
@RequirePermission('payments:view')
@Controller(`${INTERNAL_PREFIX}/payments`)
export class PaymentsListController {
  constructor(
    @Inject(ListPayments) private readonly listPayments: ListPayments,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List Payments with their latest attempt (operator)',
    description:
      'Filters: status, gatewayId (any attempt), pricingPlanId (checkout Payments of that Pricing Plan), q (Payment id or Upstream Reference), createdFrom, createdTo (YYYY-MM-DD, UTC). Sort: createdAt or amount, asc or desc. Keyset paging with an opaque cursor; limit 1 to 100 (default 20).',
  })
  @ApiOkResponse({
    description:
      '`{ items, nextCursor }`; `nextCursor` is null on the last page',
  })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async list(
    @CurrentReadScope() scope: ReadScope,
    @Query(new ZodValidationPipe(paymentsListQuerySchema))
    query: PaymentsListQuery,
  ) {
    const page = await this.listPayments.execute(scope, query);
    return {
      items: page.items.map(paymentListItemView),
      nextCursor: page.nextCursor,
    };
  }
}

import { Get, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOperation } from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../common/filters/error-response.dto.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
} from '../../../identity/port/index.js';
import { ListReviews } from '../../application/use-cases/console/list-reviews.js';
import type { OrganizationScope } from '../../domain/value-objects/organization-scope.js';
import { reviewListItemView } from './console/reviews.controller.js';
import {
  type ReviewsListQuery,
  reviewsListQuerySchema,
} from './console/reviews-list.query.js';

/**
 * Reviews for a tool using an Agent key, in Test Mode, to read only: resolving
 * one needs its own Permission, which no Agent key holds (ADR 0013).
 */
@AgentController('reviews')
export class AgentReviewsController {
  constructor(
    @Inject(ListReviews) private readonly listReviews: ListReviews,
  ) {}

  @Get()
  @AgentEndpoint('payments:view')
  @ApiOperation({
    summary: "List the Organization's Test Reviews and why each one opened",
    description:
      'Filters: reason, gatewayId, state (open, the default, or closed), q (Payment id, Attempt Key or Upstream Reference). Sorted by the time the Review opened, oldest first unless order=desc. Keyset paging with an opaque cursor; limit 1 to 100 (default 20).',
  })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async list(
    @CurrentScope() scope: OrganizationScope,
    @Query(new ZodValidationPipe(reviewsListQuerySchema))
    query: ReviewsListQuery,
  ) {
    const page = await this.listReviews.execute(scope, query);
    return {
      items: page.items.map(reviewListItemView),
      nextCursor: page.nextCursor,
    };
  }
}

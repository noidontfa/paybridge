import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  MODES,
  publicModeOf,
  type PublicMode,
} from '../../port/organization-scope.js';
import type { Payment } from '../../domain/entities/payment.js';
import type { PaymentTransaction } from '../../domain/entities/payment-transaction.js';
import {
  ATTEMPT_STATUSES,
  type AttemptStatus,
  PAYMENT_STATUSES,
  type PaymentStatus,
  REVIEW_REASONS,
  type ReviewReason,
} from '../../domain/statuses.js';
import type { NextAction } from '../../port/index.js';

/**
 * One attempt as `GET /payments/:id` returns it. Raw gateway responses,
 * provider metadata and the provider reference stay internal.
 */
export class AttemptDetailResponseDto {
  @ApiProperty({ format: 'uuid', description: 'The Attempt Key' })
  id: string;

  @ApiProperty({ example: 'fake' })
  gatewayId: string;

  @ApiProperty({ enum: ATTEMPT_STATUSES })
  status: AttemptStatus;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description:
      'What the customer must do next (REDIRECT, QR_CODE, CLIENT_SDK, ...), when present. A CLIENT_SDK action may carry clientParams, an optional string-to-string map for the client SDK, returned unchanged',
    example: { type: 'REDIRECT', url: 'https://gateway.example/pay/abc' },
  })
  nextAction?: NextAction;

  @ApiPropertyOptional({ enum: REVIEW_REASONS })
  reviewReason?: ReviewReason;

  @ApiPropertyOptional({ format: 'date-time' })
  reviewOpenedAt?: string;

  @ApiProperty()
  refundRequired: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

/** A Payment with all its attempts (oldest first), as `GET /payments/:id` returns it. */
export class PaymentDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'order-2026-0001' })
  upstreamReference: string;

  @ApiProperty({
    enum: MODES.map(publicModeOf),
    description:
      'The Mode the Payment belongs to: "test" for a Test API Key, "live" otherwise',
  })
  mode: PublicMode;

  @ApiProperty({ example: '150000' })
  amount: string;

  @ApiProperty({ example: 'VND' })
  currency: string;

  @ApiProperty({ enum: PAYMENT_STATUSES })
  status: PaymentStatus;

  @ApiProperty({ format: 'date-time' })
  expiresAt: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;

  @ApiProperty({ type: [AttemptDetailResponseDto] })
  attempts: AttemptDetailResponseDto[];
}

export function toAttemptDetailResponse(
  attempt: PaymentTransaction,
): AttemptDetailResponseDto {
  return {
    id: attempt.id,
    gatewayId: attempt.gatewayId,
    status: attempt.status,
    ...(attempt.nextAction && { nextAction: attempt.nextAction }),
    ...(attempt.reviewReason && { reviewReason: attempt.reviewReason }),
    ...(attempt.reviewOpenedAt && {
      reviewOpenedAt: attempt.reviewOpenedAt.toISOString(),
    }),
    refundRequired: attempt.refundRequired,
    createdAt: attempt.createdAt.toISOString(),
    updatedAt: attempt.updatedAt.toISOString(),
  };
}

export function toPaymentDetailResponse(
  payment: Payment,
): PaymentDetailResponseDto {
  return {
    id: payment.id,
    upstreamReference: payment.merchantOrderId,
    mode: publicModeOf(payment.mode),
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    expiresAt: payment.expiresAt.toISOString(),
    createdAt: payment.createdAt.toISOString(),
    updatedAt: payment.updatedAt.toISOString(),
    attempts: payment.attempts.map(toAttemptDetailResponse),
  };
}

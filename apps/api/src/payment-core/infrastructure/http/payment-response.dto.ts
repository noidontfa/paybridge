import { ApiProperty } from '@nestjs/swagger';
import {
  MODES,
  publicModeOf,
  type Mode,
  type PublicMode,
} from '../../port/organization-scope.js';
import type { PaymentSnapshot } from '../../application/use-cases/create-payment.js';
import type { Payment } from '../../domain/entities/payment.js';
import { PAYMENT_STATUSES, type PaymentStatus } from '../../domain/statuses.js';

/** A Payment as the HTTP API returns it. */
export class PaymentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: PAYMENT_STATUSES })
  status: PaymentStatus;

  @ApiProperty({ example: '150000' })
  amount: string;

  @ApiProperty({ example: 'VND' })
  currency: string;

  @ApiProperty({ example: 'order-2026-0001' })
  upstreamReference: string;

  @ApiProperty({
    enum: MODES.map(publicModeOf),
    description:
      'The Mode the Payment belongs to: "test" for a Test API Key, "live" otherwise',
  })
  mode: PublicMode;

  @ApiProperty({ format: 'date-time' })
  expiresAt: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

/**
 * Maps a stored create-time snapshot (idempotent replay) to the response. The
 * snapshot predates Modes, so the Mode is the Payment's own: a replay runs in
 * the Mode of the key it was first made with.
 */
export function snapshotToPaymentResponse(
  snapshot: PaymentSnapshot,
  mode: Mode,
): PaymentResponseDto {
  return {
    id: snapshot.id,
    status: snapshot.status as PaymentStatus,
    amount: snapshot.amount,
    currency: snapshot.currency,
    upstreamReference: snapshot.upstreamReference,
    mode: publicModeOf(mode),
    expiresAt: snapshot.expiresAt,
    createdAt: snapshot.createdAt,
  };
}

export function toPaymentResponse(payment: Payment): PaymentResponseDto {
  return {
    id: payment.id,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency,
    upstreamReference: payment.merchantOrderId,
    mode: publicModeOf(payment.mode),
    expiresAt: payment.expiresAt.toISOString(),
    createdAt: payment.createdAt.toISOString(),
  };
}

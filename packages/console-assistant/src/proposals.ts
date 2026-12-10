/**
 * Proposed Changes (GLOSSARY, ADR 0019): what the Console Assistant may suggest
 * and the User confirms on a card. The agent never writes; the browser calls the
 * existing `/internal` write route with the User's session after the confirm.
 */
export type ReviewResolution = 'SUCCEEDED' | 'FAILED' | 'NOTE_ONLY';

export type ProposedChange =
  | {
      readonly kind: 'resolve_review';
      /** `review:<PaymentTransaction id>`. */
      readonly target: string;
      readonly paymentId: string;
      readonly reviewReason: string;
      readonly resolution: ReviewResolution;
      readonly note: string;
      /**
       * Sent as `amount` with SUCCEEDED: the API needs it equal to the Payment's
       * Amount. The card shows it, so the User confirms that amount too.
       */
      readonly amount?: string;
    }
  | {
      readonly kind: 'resend_webhook_delivery';
      /** `webhook_delivery:<id>`. */
      readonly target: string;
      readonly deliveryId: string;
      readonly paymentId: string;
      readonly eventKind: string;
      readonly status: string;
      readonly attempts: number;
      readonly lastHttpStatus: number | null;
      readonly note?: undefined;
    };

/** 72 hours: Payment Core's re-query window (`REVIEW_REQUERY_WINDOW_MS`). */
export const REVIEW_WINDOW_MS = 72 * 60 * 60 * 1000;

const NOTE_ONLY_REASONS = new Set(['LATE_SUCCESS_ON_CLOSED_PAYMENT', 'DUPLICATE_SUCCESS']);

interface PaymentDetail {
  readonly id: string;
  readonly status: string;
  readonly amount: string;
  readonly currency: string;
  readonly attempts?: readonly {
    readonly id: string;
    readonly status: string;
    readonly reviewReason: string | null;
    readonly reviewOpenedAt: string | null;
  }[];
}

/**
 * The API's Review rules (`decideReviewResolution` in Payment Core), checked
 * before a card is shown so the User is never asked to confirm a change that
 * will be refused. The API still decides on confirm.
 */
export function checkReviewResolution(
  payment: PaymentDetail,
  resolution: ReviewResolution,
  note: string,
  now: Date,
): { ok: true; proposal: ProposedChange } | { ok: false; reason: string } {
  const attempts = payment.attempts ?? [];
  const open = attempts.find((a) => a.status === 'REQUIRES_REVIEW');
  if (!open) {
    const closed = attempts.filter((a) => a.reviewReason);
    return {
      ok: false,
      reason: closed.length
        ? `Payment ${payment.id} has no open Review. Its Review was already closed: PaymentTransaction ${closed.map((a) => `${a.id} is ${a.status}`).join(', ')}.`
        : `Payment ${payment.id} has no Review.`,
    };
  }
  const reason = open.reviewReason ?? 'review';
  const base = { kind: 'resolve_review' as const, target: `review:${open.id}`, paymentId: payment.id, reviewReason: reason, resolution, note };
  if (NOTE_ONLY_REASONS.has(reason)) {
    if (resolution !== 'NOTE_ONLY') {
      return { ok: false, reason: `A ${reason} Review takes a note only; its status cannot be changed until refunds exist. Offer to add the note instead.` };
    }
    return { ok: true, proposal: base };
  }
  if (resolution === 'NOTE_ONLY') {
    return { ok: false, reason: `A ${reason} Review cannot take a note only: resolving it needs SUCCEEDED or FAILED, with a note.` };
  }
  const opened = open.reviewOpenedAt ? new Date(open.reviewOpenedAt) : undefined;
  const eligibleAt = opened ? new Date(opened.getTime() + REVIEW_WINDOW_MS) : undefined;
  if (!eligibleAt || now.getTime() < eligibleAt.getTime()) {
    return {
      ok: false,
      reason: `The Review opened at ${open.reviewOpenedAt} and can be resolved only after it has been open for 72 hours, from ${eligibleAt?.toISOString() ?? 'unknown'}. Until then PayBridge keeps asking the PaymentGateway.`,
    };
  }
  if (resolution === 'FAILED') return { ok: true, proposal: base };
  if (reason === 'AMOUNT_MISMATCH') {
    return { ok: false, reason: 'An AMOUNT_MISMATCH Review can only be resolved to FAILED.' };
  }
  if (payment.status !== 'PENDING') {
    return { ok: false, reason: `Payment ${payment.id} is ${payment.status}; resolving to SUCCEEDED needs a PENDING Payment.` };
  }
  return { ok: true, proposal: { ...base, amount: payment.amount } };
}

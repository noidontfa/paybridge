import { checkReviewResolution } from './proposals.js';

const now = new Date('2026-06-15T03:00:00.000Z');
const payment = (reason: string | null, openedAt: string, extra: { status?: string; txStatus?: string } = {}) => ({
  id: 'pay-1',
  status: extra.status ?? 'PENDING',
  amount: '1000000',
  currency: 'VND',
  attempts: [{ id: 'tx-1', status: extra.txStatus ?? 'REQUIRES_REVIEW', reviewReason: reason, reviewOpenedAt: openedAt }],
});
const OLD = '2026-06-11T19:00:00.000Z'; // 80 hours before now
const YOUNG = '2026-06-14T17:00:00.000Z'; // 10 hours before now

describe('checkReviewResolution: the API rules, before a card is shown', () => {
  it('proposes FAILED on a Review open 72 hours or more, targeting the Review', () => {
    const r = checkReviewResolution(payment('AMBIGUOUS_PROVIDER_STATUS', OLD), 'FAILED', 'bank says no', now);
    expect(r).toEqual({
      ok: true,
      proposal: { kind: 'resolve_review', target: 'review:tx-1', paymentId: 'pay-1', reviewReason: 'AMBIGUOUS_PROVIDER_STATUS', resolution: 'FAILED', note: 'bank says no' },
    });
  });

  it('proposes SUCCEEDED with the Payment Amount, for the User to confirm', () => {
    const r = checkReviewResolution(payment('AMBIGUOUS_PROVIDER_STATUS', OLD), 'SUCCEEDED', 'paid', now);
    expect(r.ok && r.proposal.kind === 'resolve_review' && r.proposal.amount).toBe('1000000');
  });

  it('refuses a status change inside the 72-hour window, saying when it opens', () => {
    const r = checkReviewResolution(payment('AMBIGUOUS_PROVIDER_STATUS', YOUNG), 'SUCCEEDED', 'paid', now);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining('2026-06-17T17:00:00.000Z') });
  });

  it('refuses SUCCEEDED on an amount mismatch', () => {
    const r = checkReviewResolution(payment('AMOUNT_MISMATCH', OLD), 'SUCCEEDED', 'ok', now);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining('only be resolved to FAILED') });
  });

  it('refuses SUCCEEDED when the Payment is no longer PENDING', () => {
    const r = checkReviewResolution(payment('AMBIGUOUS_PROVIDER_STATUS', OLD, { status: 'EXPIRED' }), 'SUCCEEDED', 'ok', now);
    expect(r.ok).toBe(false);
  });

  it('takes a note only on late-success and duplicate-success Reviews, at any time', () => {
    for (const reason of ['LATE_SUCCESS_ON_CLOSED_PAYMENT', 'DUPLICATE_SUCCESS']) {
      expect(checkReviewResolution(payment(reason, YOUNG), 'NOTE_ONLY', 'noted', now).ok).toBe(true);
      expect(checkReviewResolution(payment(reason, OLD), 'FAILED', 'x', now)).toEqual({ ok: false, reason: expect.stringContaining('note only') });
    }
  });

  it('refuses a note only on the other Reviews', () => {
    expect(checkReviewResolution(payment('AMBIGUOUS_PROVIDER_STATUS', OLD), 'NOTE_ONLY', 'x', now)).toEqual({ ok: false, reason: expect.stringContaining('cannot take a note only') });
  });

  it('says a Review that is already closed has nothing to resolve', () => {
    const r = checkReviewResolution(payment('AMBIGUOUS_PROVIDER_STATUS', OLD, { txStatus: 'SUCCEEDED' }), 'FAILED', 'x', now);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining('already closed: PaymentTransaction tx-1 is SUCCEEDED') });
  });
});

import type { ShopConfig } from './config.js';

/** The Payment fields the result page shows (`GET /api/payments/:id`). */
export interface PaymentView {
  readonly id: string;
  readonly status: string;
  readonly amount: string;
  readonly currency: string;
}

/**
 * Reads a Payment from PayBridge with the shop's API Key: the source of truth.
 * Anything the browser says (the `paymentId` in the URL, the success
 * callback) only tells the shop which Payment to look up, never its status.
 * Returns null when PayBridge has no such Payment for this API Key.
 */
export async function readPayment(config: ShopConfig, paymentId: string): Promise<PaymentView | null> {
  const res = await fetch(`${config.apiUrl}/api/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
  });
  // 400 for an id that is not a UUID, 404 for one that is not this Organization's.
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`PayBridge answered ${res.status} reading Payment ${paymentId}`);
  const p = (await res.json()) as PaymentView;
  return { id: p.id, status: p.status, amount: p.amount, currency: p.currency };
}

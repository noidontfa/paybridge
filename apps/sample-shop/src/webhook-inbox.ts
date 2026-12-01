import { verifySignature } from './signature.js';

// What the shop's server does with each Webhook delivery. In memory on
// purpose, so the sample stays short: a real shop stores received event ids
// and grants durably (a database table), or a restart forgets them.
//
// Why it works this way:
// - Trust nothing in a delivery until its signature verifies. A refused one
//   is kept only as "something was refused, and why".
// - Deduplicate by event id. PayBridge delivers at least once: a Webhook can
//   arrive twice (a retry after a timeout, a resend from the Console), and
//   Webhooks of one Payment can arrive in any order.
// - Grant access only on a verified `payment.succeeded`, never from the
//   browser (the redirect, the success callback), which anyone can fake.
//   Granting is idempotent: one Pricing Plan per Customer Reference, once.

export interface ReceivedWebhook {
  readonly eventId: string;
  readonly kind: string;
  readonly receivedAt: string;
  readonly verified: true;
  /** A repeat of an event id already received: it changed nothing. */
  readonly duplicate: boolean;
}

export interface RefusedWebhook {
  readonly receivedAt: string;
  readonly reason: string;
}

export interface Unlock {
  readonly customerReference: string;
  readonly pricingPlanId: string;
  readonly pricingPlanName: string;
  readonly paymentId: string;
  readonly unlockedAt: string;
}

/** The Webhook envelope fields this shop reads (see the API's Webhook docs). */
interface PaymentEvent {
  readonly id: string;
  readonly type: string;
  readonly data: {
    readonly paymentId: string;
    readonly checkoutOrigin?: {
      readonly pricingPlanId: string;
      readonly pricingPlanName: string;
      readonly customerReference: string | null;
    };
  };
}

export interface WebhookInbox {
  /** Handles one delivery: its `paybridge-signature` header and raw body. */
  receive(header: string | undefined, rawBody: string): { status: 200 | 400 };
  forPayment(paymentId: string): { webhooks: ReceivedWebhook[]; unlock: Unlock | null };
  unverified(): RefusedWebhook[];
  unlocks(): Unlock[];
}

export function createWebhookInbox(options: { secret: string; now: () => Date }): WebhookInbox {
  const seenEventIds = new Set<string>();
  const byPayment = new Map<string, ReceivedWebhook[]>();
  const refused: RefusedWebhook[] = [];
  /** Keyed by Customer Reference and Pricing Plan: what was bought, by whom. */
  const unlocks = new Map<string, Unlock>();

  function grant(event: PaymentEvent, at: string): void {
    const origin = event.data.checkoutOrigin;
    // Only Embedded Checkout Payments name a Pricing Plan and a Customer.
    if (!origin?.customerReference) return;
    const key = `${origin.customerReference}\n${origin.pricingPlanId}`;
    if (unlocks.has(key)) return;
    unlocks.set(key, {
      customerReference: origin.customerReference,
      pricingPlanId: origin.pricingPlanId,
      pricingPlanName: origin.pricingPlanName,
      paymentId: event.data.paymentId,
      unlockedAt: at,
    });
  }

  return {
    receive(header, rawBody) {
      const receivedAt = options.now().toISOString();
      const check = verifySignature(options.secret, header, rawBody, options.now());
      const event = check.ok ? parseEvent(rawBody) : null;
      if (!event) {
        refused.push({ receivedAt, reason: check.ok ? 'not a Payment Event' : check.reason });
        return { status: 400 };
      }
      const duplicate = seenEventIds.has(event.id);
      seenEventIds.add(event.id);
      const list = byPayment.get(event.data.paymentId) ?? [];
      list.push({ eventId: event.id, kind: event.type, receivedAt, verified: true, duplicate });
      byPayment.set(event.data.paymentId, list);
      if (!duplicate && event.type === 'payment.succeeded') grant(event, receivedAt);
      // 200 for duplicates too: the delivery was handled, so PayBridge stops retrying.
      return { status: 200 };
    },
    forPayment(paymentId) {
      return {
        webhooks: [...(byPayment.get(paymentId) ?? [])],
        unlock: [...unlocks.values()].find((u) => u.paymentId === paymentId) ?? null,
      };
    },
    unverified: () => [...refused],
    unlocks: () => [...unlocks.values()],
  };
}

function parseEvent(rawBody: string): PaymentEvent | null {
  try {
    const value = JSON.parse(rawBody) as Partial<PaymentEvent> | null;
    if (typeof value?.id !== 'string' || typeof value.type !== 'string') return null;
    if (typeof value.data?.paymentId !== 'string') return null;
    return value as PaymentEvent;
  } catch {
    return null;
  }
}

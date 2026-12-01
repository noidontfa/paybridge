import { createHmac } from 'node:crypto';
import { createWebhookInbox } from './webhook-inbox.js';

const SECRET = 'whsec_pb_test_secret';
const NOW = new Date('2026-12-01T10:00:00Z');
const PAYMENT = '6f1c2a52-0000-4000-8000-000000000001';
const PLAN = '7a2b3c4d-0000-5000-8000-000000000002';

function event(id: string, type: string, paymentId = PAYMENT) {
  return JSON.stringify({
    id,
    type,
    createdAt: NOW.toISOString(),
    organizationId: 'org-1',
    mode: 'test',
    data: {
      paymentId,
      status: type === 'payment.succeeded' ? 'SUCCEEDED' : 'PENDING',
      checkoutOrigin: {
        pricingPlanId: PLAN,
        pricingPlanName: 'Basic',
        customerReference: 'demo-user-1',
        customerEmail: null,
      },
    },
  });
}

const sign = (body: string, secret = SECRET) => {
  const t = Math.floor(NOW.getTime() / 1000);
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
};

function inbox() {
  return createWebhookInbox({ secret: SECRET, now: () => NOW });
}

describe('Webhook inbox', () => {
  it('records a verified Webhook for its Payment and answers 200', () => {
    const shop = inbox();
    const body = event('evt_1', 'payment.created');
    expect(shop.receive(sign(body), body)).toEqual({ status: 200 });
    expect(shop.forPayment(PAYMENT).webhooks).toEqual([
      { eventId: 'evt_1', kind: 'payment.created', receivedAt: NOW.toISOString(), verified: true, duplicate: false },
    ]);
  });

  it('marks a repeat of an event id as duplicate', () => {
    const shop = inbox();
    const body = event('evt_1', 'payment.created');
    shop.receive(sign(body), body);
    expect(shop.receive(sign(body), body)).toEqual({ status: 200 });
    expect(shop.forPayment(PAYMENT).webhooks.map((w) => [w.eventId, w.duplicate])).toEqual([
      ['evt_1', false],
      ['evt_1', true],
    ]);
  });

  it('answers 400 to a bad signature, records it as unverified and trusts none of its content', () => {
    const shop = inbox();
    const body = event('evt_forged', 'payment.succeeded');
    expect(shop.receive(sign(body, 'whsec_pb_wrong'), body)).toEqual({ status: 400 });
    expect(shop.unverified()).toEqual([{ receivedAt: NOW.toISOString(), reason: 'no signature matches' }]);
    expect(shop.forPayment(PAYMENT)).toEqual({ webhooks: [], unlock: null });
  });

  it('answers 400 to a signed body that is not a Payment Event', () => {
    const shop = inbox();
    expect(shop.receive(sign('not json'), 'not json')).toEqual({ status: 400 });
  });

  it('unlocks the Pricing Plan for the Customer Reference on a verified payment.succeeded', () => {
    const shop = inbox();
    const body = event('evt_2', 'payment.succeeded');
    shop.receive(sign(body), body);
    expect(shop.forPayment(PAYMENT).unlock).toEqual({
      customerReference: 'demo-user-1',
      pricingPlanId: PLAN,
      pricingPlanName: 'Basic',
      paymentId: PAYMENT,
      unlockedAt: NOW.toISOString(),
    });
  });

  it('does not unlock on other kinds', () => {
    const shop = inbox();
    for (const [id, kind] of [
      ['evt_1', 'payment.created'],
      ['evt_3', 'payment.cancelled'],
      ['evt_4', 'payment.expired'],
    ] as const) {
      const body = event(id, kind);
      shop.receive(sign(body), body);
    }
    expect(shop.forPayment(PAYMENT).unlock).toBeNull();
  });

  it('unlocks once: a redelivered payment.succeeded changes nothing', () => {
    let now = NOW;
    const shop = createWebhookInbox({ secret: SECRET, now: () => now });
    const body = event('evt_2', 'payment.succeeded');
    shop.receive(sign(body), body);
    now = new Date(NOW.getTime() + 60_000);
    shop.receive(sign(body), body);
    expect(shop.unlocks()).toHaveLength(1);
    expect(shop.forPayment(PAYMENT).unlock?.unlockedAt).toBe(NOW.toISOString());
  });

  it('keeps Webhooks of other Payments apart', () => {
    const shop = inbox();
    const other = event('evt_9', 'payment.succeeded', 'another-payment');
    shop.receive(sign(other), other);
    expect(shop.forPayment(PAYMENT)).toEqual({ webhooks: [], unlock: null });
  });
});

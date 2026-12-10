// MiniShop's existing API: what an assistant could call as tools.
// Every call takes the signed-in principal; scoping is enforced HERE, not in the assistant.
import { ORDERS, PRODUCTS, REFUND_REQUESTS, SHIPMENTS, STATUS_CHANGES, type Order, type OrderStatus, type Role, type StoreId } from './data.ts';

export interface Principal { email: string; store: StoreId; role: Role }
export class Forbidden extends Error {}

const mine = (p: Principal) => (o: { store: StoreId }) => o.store === p.store;
const total = (o: Order) => o.lines.reduce((s, l) => s + l.qty * PRODUCTS.find((x) => x.sku === l.sku)!.price, 0);
const view = (o: Order) => ({ ...o, total: total(o) });

/** Read: orders of the principal's store, newest first. */
export function listOrders(p: Principal, f: { status?: OrderStatus; createdFrom?: string; createdTo?: string; limit?: number } = {}) {
  return ORDERS.filter(mine(p))
    .filter((o) => !f.status || o.status === f.status)
    .filter((o) => !f.createdFrom || o.createdAt >= f.createdFrom)
    .filter((o) => !f.createdTo || o.createdAt < f.createdTo)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, f.limit ?? 20)
    .map(view);
}

/** Read: one order with its shipment, refund request and status history. Not found = null (same as another store's). */
export function getOrder(p: Principal, id: string) {
  const o = ORDERS.find((x) => x.id === id && x.store === p.store);
  if (!o) return null;
  return {
    ...view(o),
    shipment: SHIPMENTS.find((s) => s.orderId === id) ?? null,
    refundRequest: REFUND_REQUESTS.find((r) => r.orderId === id) ?? null,
    history: STATUS_CHANGES.filter((c) => c.orderId === id),
  };
}

/** Read: open refund requests. MANAGER only. */
export function listOpenRefunds(p: Principal) {
  if (p.role !== 'MANAGER') throw new Forbidden('refunds are visible to managers');
  return REFUND_REQUESTS.filter((r) => !r.decision && ORDERS.some((o) => o.id === r.orderId && o.store === p.store));
}

/** Write: cancel an order that is not shipped yet. The assistant may only PROPOSE this; the UI calls it after the user confirms. */
export function cancelOrder(p: Principal, id: string, reason: string) {
  const o = ORDERS.find((x) => x.id === id && x.store === p.store);
  if (!o) throw new Error('not found');
  if (!['PENDING_PAYMENT', 'PAID'].includes(o.status)) throw new Error(`cannot cancel a ${o.status} order`);
  return { orderId: id, from: o.status, to: 'CANCELLED' as const, by: p.email, reason };
}

/** Write: decide a refund request. MANAGER only; proposal + confirm, like cancelOrder. */
export function decideRefund(p: Principal, orderId: string, decision: 'APPROVED' | 'REJECTED') {
  if (p.role !== 'MANAGER') throw new Forbidden('only managers decide refunds');
  const r = REFUND_REQUESTS.find((x) => x.orderId === orderId && !x.decision);
  if (!r) throw new Error('no open refund request');
  return { orderId, decision, decidedBy: p.email };
}

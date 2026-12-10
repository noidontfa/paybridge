import { describe, expect, it } from 'vitest';
import { cancelOrder, decideRefund, Forbidden, getOrder, listOpenRefunds, listOrders } from './api.ts';

const staff = { email: 'lan.staff@minishop.test', store: 'hanoi', role: 'STAFF' } as const;
const manager = { email: 'minh.manager@minishop.test', store: 'hanoi', role: 'MANAGER' } as const;

describe('MiniShop API', () => {
  it('scopes orders to the store', () => {
    expect(listOrders(staff).map((o) => o.id)).not.toContain('SG-2001');
    expect(getOrder(staff, 'SG-2001')).toBeNull();
  });
  it('computes totals from declared prices', () => {
    expect(getOrder(staff, 'HN-1002')!.total).toBe(640000);
  });
  it('hides refunds from staff', () => {
    expect(() => listOpenRefunds(staff)).toThrow(Forbidden);
    expect(listOpenRefunds(manager).map((r) => r.orderId)).toEqual(['HN-1004']);
  });
  it('guards writes', () => {
    expect(() => cancelOrder(staff, 'HN-1003', 'x')).toThrow(/SHIPPED/);
    expect(cancelOrder(staff, 'HN-1008', 'x').to).toBe('CANCELLED');
    expect(() => decideRefund(staff, 'HN-1004', 'APPROVED')).toThrow(Forbidden);
  });
});

import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createModeHandlers } from './handlers';
import { MockStore } from './store';

// The mocked API keeps one store per Mode, as the real API keeps one data set
// per Mode (ADR 0011), and picks it from the BFF's `X-Mode` header.

const NOW = new Date('2026-11-25T03:00:00.000Z');
const BASE = 'http://api.test';

const live = new MockStore(NOW);
live.payments.push({
  id: 'pay-live',
  upstreamReference: 'order-live',
  amount: '1000',
  currency: 'VND',
  status: 'PENDING',
  expiresAt: NOW.toISOString(),
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
});
const test = new MockStore(NOW);

const server = setupServer(...createModeHandlers({ baseUrl: BASE, stores: { live, test } }));
beforeAll(() => server.listen());
afterAll(() => server.close());

async function paymentIds(mode?: string): Promise<string[]> {
  const response = await fetch(`${BASE}/internal/payments`, { headers: mode ? { 'x-mode': mode } : {} });
  const body = (await response.json()) as { items: { id: string }[] };
  return body.items.map((p) => p.id);
}

describe('the mocked API per Mode', () => {
  it('answers a Test-Mode request from the Test store only', async () => {
    expect(await paymentIds('test')).toEqual([]);
  });

  it('answers Live, or no Mode, from the Live store', async () => {
    expect(await paymentIds('live')).toEqual(['pay-live']);
    expect(await paymentIds()).toEqual(['pay-live']);
  });

  it('keeps Users, which belong to the Organization, the same in both Modes', async () => {
    live.users.splice(1);
    const names = async (mode: string) =>
      ((await (await fetch(`${BASE}/internal/users`, { headers: { 'x-mode': mode } })).json()) as { items: { name: string }[] }).items.map(
        (u) => u.name,
      );
    expect(await names('test')).toEqual(await names('live'));
    expect(await names('test')).toHaveLength(1);
  });

  it('writes to the chosen Mode only', async () => {
    const created = await fetch(`${BASE}/internal/api-keys`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mode': 'test' },
      body: JSON.stringify({ label: 'Test key' }),
    });
    expect(created.ok).toBe(true);
    expect(test.apiKeys.map((k) => k.label)).toEqual(['Test key']);
    expect(live.apiKeys).toEqual([]);
  });
});

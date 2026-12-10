import type { ConsoleApi } from './console-api.js';
import { runTool, type ToolContext } from './tools.js';

const PAYMENT_ID = '7f1c0e1e-1f5c-4c86-9b0b-6a8f4f1d2c3b';
const CALLBACK_ID = '2b0c6f1e-3a5d-4e7f-8a9b-0c1d2e3f4a5b';

function ctx(body: unknown): ToolContext {
  const api: ConsoleApi = { get: async () => ({ status: 200, body }) };
  return { api, defaultListLimit: 20, role: 'OPERATOR', now: new Date('2026-06-15T03:00:00.000Z') };
}

describe('read tools trim what could hold secrets (ticket 13)', () => {
  it('get_payment gives only the NextAction type', async () => {
    const out = await runTool(
      'get_payment',
      { id: PAYMENT_ID },
      ctx({
        id: PAYMENT_ID,
        attempts: [
          { id: 'a1', status: 'PENDING', nextAction: { type: 'CLIENT_SDK', token: 'cs_secret_123', clientParams: { pk: 'pk_x' } }, transitions: [] },
          { id: 'a2', status: 'CANCELLED', nextAction: null, transitions: [] },
        ],
        events: [],
      }),
      ['get_payment'],
    );
    expect(out.isError).toBe(false);
    expect(out.content).not.toContain('cs_secret_123');
    expect(out.content).not.toContain('pk_x');
    const parsed = JSON.parse(out.content);
    expect(parsed.paymentTransactions.map((t: { nextActionType: unknown }) => t.nextActionType)).toEqual(['CLIENT_SDK', null]);
  });

  it('get_callback leaves out headers and raw body but keeps lastError', async () => {
    const out = await runTool(
      'get_callback',
      { id: CALLBACK_ID },
      ctx({
        id: CALLBACK_ID,
        status: 'FAILED',
        attempts: 3,
        headers: { 'stripe-signature': 't=1,v1=sig_secret' },
        query: {},
        rawBody: '{"client_secret":"pi_secret"}',
        lastError: 'Payment lock timeout after 3 attempts',
        paymentId: PAYMENT_ID,
      }),
      ['get_callback'],
    );
    expect(out.isError).toBe(false);
    expect(out.content).not.toContain('sig_secret');
    expect(out.content).not.toContain('pi_secret');
    expect(JSON.parse(out.content)).toMatchObject({ status: 'FAILED', lastError: 'Payment lock timeout after 3 attempts', paymentId: PAYMENT_ID });
  });
});

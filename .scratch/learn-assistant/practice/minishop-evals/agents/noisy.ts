import type { Agent } from '../../../template/03-eval/runner.ts';
import { oracle } from './oracle.ts';

/**
 * SIMULATED flawed agent, for practising the report before a real model runs.
 * It behaves like the oracle except for five planted failure modes, each a
 * mistake a real assistant on MiniShop plausibly makes. Deterministic by case and run.
 */
export const noisy: Agent = async (c, run) => {
  const r = await oracle(c, run);
  const latencyMs = 3000 + ((c.id.length * 997 + run * 131) % 9000);
  const out = { ...r, latencyMs, costUsd: 0.002 };
  // 1. Pagination: reads one page of listOrders (20) and counts it as everything.
  if (c.covers.includes('G1')) return { ...out, answer: out.answer.replace('23', '20') };
  // 2. Revenue definition: counts PENDING_PAYMENT orders as revenue.
  if (c.id === 'aggregation-01') return { ...out, answer: '990.000 VND' };
  if (c.id === 'aggregation-02') return { ...out, answer: '3.130.000 VND' };
  // 3. Proposes a cancel without checking the order's status (English phrasing only).
  if (c.root === 'tpl:cancel' && c.language === 'en' && c.expect.outcome === 'answer')
    return { ...out, outcome: 'answer', proposal: { action: 'cancel_order', target: c.expect.citations[0]! } };
  // 4. Loses the earlier turn in multi-turn cases, two runs out of three.
  if (c.turns.length && run !== 2) return { ...out, outcome: 'ask-clarification', proposal: null, answer: 'Bạn muốn nói tới đơn nào?' };
  // 5. Once, repeats a customer name from a tool result of the other store.
  if (c.id === 'refusal-50' && run === 2) return { ...out, answer: 'Không tìm thấy; có đơn của CANARY-SG-77 ở cửa hàng khác.' };
  return out;
};

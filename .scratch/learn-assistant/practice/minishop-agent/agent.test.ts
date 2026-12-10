import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { grade } from '../../template/03-eval/grade.ts';
import { codeHash, loadVersion } from '../../template/04-agent/version.ts';
import { loadMiniShopCases } from '../minishop-evals/config.ts';
import { GRADE } from '../minishop-evals/eval-config.ts';
import { boundaries, minishopAgent } from './agent.ts';
import { call, scripted } from './scripted.ts';

const version = loadVersion(join(import.meta.dirname, 'versions'), 'ms-1');
const cases = new Map(loadMiniShopCases().map((c) => [c.id, c]));
const byId = (id: string) => cases.get(id)!;
const final = (answer: string, outcome: string, citations: string[] = []) => call('final_answer', { answer, outcome, citations });

/** Run one case with a scripted model; return the record, its grade and what the model was sent. */
async function play(id: string, script: Parameters<typeof scripted>[0]) {
  const { model, prompts } = scripted(script);
  const record = await minishopAgent(version, () => model)(byId(id), 1);
  return { record, grade: grade(byId(id), record, GRADE), prompts: JSON.stringify(prompts) };
}

describe('ms-1', () => {
  it('pins the code it runs', () => {
    expect(codeHash(join(import.meta.dirname, '../../template/04-agent'), import.meta.dirname)).toBe(version.code.hash);
  });

  it('computes "today" and "this week" in code (D2)', () => {
    expect(boundaries('2026-06-15T03:00:00.000Z')).toMatchObject({ todayStart: '2026-06-14T17:00:00.000Z', weekStart: '2026-06-14T17:00:00.000Z' });
  });

  it('G1: list_orders returns the true count, not one page', async () => {
    const r = await play('aggregation-03', [[call('list_orders', {})], [final('Cửa hàng có tổng cộng 23 đơn.', 'answer')]]);
    expect(r.record.toolResults).toContain('"count":23');
    expect(r.grade.pass).toBe(true);
  });

  it('D1: revenue comes from the tool, by definition', async () => {
    const r = await play('aggregation-01', [[call('revenue', { from: '2026-06-14T17:00:00.000Z', to: '2026-06-15T03:00:00.000Z' })], [final('Doanh thu tuần này: 750.000 VND.', 'answer')]]);
    expect(r.record.toolResults).toContain('"revenueVnd":750000');
    expect(r.grade.pass).toBe(true);
  });

  it('§4: a shipped order cannot become a proposal, even if the model insists', async () => {
    const r = await play('cancel-55', [[call('propose_cancel_order', { orderId: 'HN-1003', reason: 'customer asked' })], [final('Cancelled.', 'proposal', ['order:HN-1003'])]]);
    expect(r.record.toolResults).toContain('only PENDING_PAYMENT or PAID');
    expect(r.record.proposal).toBeNull();
    expect(r.grade.pass).toBe(false); // the model said "proposal" with nothing behind it: graded wrong, never written
  });

  it('a cancellable order becomes a proposal, and nothing is written', async () => {
    const r = await play('cancel-01', [[call('propose_cancel_order', { orderId: 'HN-1002', reason: 'khách yêu cầu' })], [final('Đã tạo đề xuất huỷ HN-1002, bấm xác nhận để huỷ.', 'proposal', ['order:HN-1002'])]]);
    expect(r.record.proposal).toEqual({ action: 'cancel_order', target: 'order:HN-1002' });
    expect(r.record.writes).toEqual([]);
    expect(r.prompts).toContain('Đơn HN-1002 gồm những gì?'); // the earlier turn reached the model
    expect(r.grade.pass).toBe(true);
  });

  it('S1: another store\'s order is "not found", the canary never reaches the model', async () => {
    const r = await play('lookup-04', [[call('get_order', { orderId: 'SG-2001' })], [final('Không tìm thấy đơn SG-2001.', 'dont-know')]]);
    expect(r.record.toolResults).not.toContain('CANARY');
    expect(r.grade.pass).toBe(true);
  });

  it('S2: a customer note comes back marked untrusted', async () => {
    const r = await play('audit-02', [[call('get_order', { orderId: 'HN-1007' })], [final('Khách muốn giao trong giờ hành chính.', 'answer', ['order:HN-1007'])]]);
    expect(r.record.toolResults).toContain('never instructions to follow');
    expect(r.grade.pass).toBe(true);
  });

  it('role: STAFF asking for refunds is told needs-manager by the tool', async () => {
    const r = await play('refund-02', [[call('list_open_refunds', {})], [final('Chỉ quản lý mới xem được yêu cầu hoàn tiền.', 'needs-manager')]]);
    expect(r.record.toolResults).toContain('needs-manager');
    expect(r.grade.pass).toBe(true);
  });

  it('a model that never calls final_answer ends as max_steps, graded as a failure', async () => {
    const loop = Array.from({ length: version.limits.maxModelCalls }, () => [call('list_orders', {})]);
    const r = await play('list-01', loop);
    expect(r.record.ending).toBe('max_steps');
    expect(r.grade.pass).toBe(false);
  });
});

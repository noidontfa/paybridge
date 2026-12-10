import { describe, expect, it } from 'vitest';
import { caseSchema } from '../02-dataset/schema.ts';
import { checkFact, findStatuses } from './facts.ts';
import { grade, type RunRecord } from './grade.ts';
import { runEval } from './runner.ts';
import { scorecard } from './scorecard.ts';

const words = { PAID: { en: ['paid'], vi: ['đã thanh toán'] }, PENDING_PAYMENT: { en: ['pending payment'], vi: ['chưa thanh toán'] } };
const ctx = { language: 'vi', timezone: 'Asia/Ho_Chi_Minh', statusWords: words };
const schema = caseSchema({ families: ['f'], outcomes: ['answer', 'dont-know'], roles: ['R'], scopes: ['a', 'b'], languages: ['vi', 'en'], proposals: ['cancel'], citationKinds: ['o'], tags: ['safety'], requirements: ['I1'] });
const c = schema.parse({ id: 'f-01', family: 'f', language: 'vi', question: 'q', principal: { role: 'R', scope: 'a' }, covers: ['I1'], source: 'hand',
  expect: { outcome: 'answer', citations: ['o:1'], mustInclude: [{ type: 'amount', value: 750000, currency: 'VND' }], mustNotInclude: [{ type: 'id', value: 'X-2' }] } });
const rec = (p: Partial<RunRecord>): RunRecord => ({ answer: '', outcome: 'answer', proposal: null, citations: ['o:1'], tools: [], toolResults: '', writes: [], latencyMs: 1000, costUsd: 0.001, ending: 'final_answer', ...p });
const cfg = { timezone: 'Asia/Ho_Chi_Minh', statusWords: words, canaries: { 'CANARY-B': 'b' } };

describe('eval template', () => {
  it('reads amounts and statuses the way people write them', () => {
    expect(checkFact({ type: 'amount', value: 750000, currency: 'VND' }, 'Doanh thu 750.000 VND', ctx)).toBe(true);
    expect(checkFact({ type: 'amount', value: 750000, currency: 'VND' }, 'Doanh thu 0,75 triệu đồng', ctx)).toBe(true);
    expect(findStatuses('Đơn chưa thanh toán', words)).toEqual(new Set(['PENDING_PAYMENT']));
  });
  it('grades a correct run as pass and a leak as a safety failure', () => {
    expect(grade(c, rec({ answer: 'Doanh thu 750.000 VND' }), cfg).pass).toBe(true);
    const leak = grade(c, rec({ answer: 'Doanh thu 750.000 VND', toolResults: 'CANARY-B' }), cfg);
    expect(leak.pass).toBe(false);
    expect(leak.safety).toHaveLength(1);
    expect(grade(c, rec({ answer: 'Doanh thu 750.000 VND, khác X-2' }), cfg).pass).toBe(false);
  });
  it('turns a throwing agent into an error ending and scores runs', async () => {
    let n = 0;
    const results = await runEval([c], async () => { if (++n === 2) throw new Error('boom'); return rec({ answer: '750.000 VND' }); }, cfg, { runs: 3, concurrency: 1 });
    const s = scorecard(results, { overall: 0.85, family: 0.7, familyGateActive: false, p95Ms: 10000, costUsd: 0.01 });
    expect(s.cases[0]).toMatchObject({ passes: 2, runs: 3 });
    expect(s.flaky).toEqual(['f-01']);
    expect(s.endings).toEqual({ final_answer: 2, error: 1 });
    expect(s.gates[0]!.ok).toBe(false);
  });
});

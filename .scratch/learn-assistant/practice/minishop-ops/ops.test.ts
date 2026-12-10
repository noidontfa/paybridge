import { describe, expect, it } from 'vitest';
import type { RunRecord } from '../../template/03-eval/grade.ts';
import { groundingFlags, turnLog } from '../../template/05-ops/log.ts';
import { alerts, daily } from '../../template/05-ops/monitor.ts';
import { redact } from '../../template/05-ops/redact.ts';
import { draftCase } from '../../template/06-feedback/draft.ts';
import { triage } from '../../template/06-feedback/triage.ts';
import { loadMiniShopCases, schema } from '../minishop-evals/config.ts';
import { baselineOf, loadLogs, loadRules } from './run-ops.ts';

const rec = (p: Partial<RunRecord>): RunRecord => ({ answer: '', outcome: 'answer', proposal: null, citations: [], tools: [], toolResults: '', writes: [], latencyMs: 1000, costUsd: 0.001, ending: 'final_answer', ...p });

describe('05-ops', () => {
  it('redacts emails and Vietnamese phone numbers, keeps order codes', () => {
    expect(redact('Khách 0912 345 678, +84 912345678, lan@example.com, đơn HN-1003, năm 2026')).toBe('Khách <phone>, <phone>, <email>, đơn HN-1003, năm 2026');
  });

  it('flags a citation no tool returned, and any write', () => {
    expect(groundingFlags(rec({ citations: ['order:HN-1003', 'order:HN-1010'], toolResults: '{"id":"HN-1003"}' }))).toEqual(['ungrounded-citation:order:HN-1010']);
    expect(groundingFlags(rec({ writes: ['cancelOrder HN-1002'] }))).toEqual(['write']);
  });

  it('logs hashed users and redacted text', () => {
    const l = turnLog({ ts: 't', turnId: '1', version: 'ms-1', codeHash: 'h', userId: 'lan.staff@minishop.test', salt: 's', role: 'STAFF', scope: 'hanoi', question: 'gọi 0912345678' }, rec({ answer: 'ok' }));
    expect(l.user).toMatch(/^u_[0-9a-f]{10}$/);
    expect(JSON.stringify(l)).not.toContain('lan.staff');
    expect(l.question).toBe('gọi <phone>');
  });

  it('finds the three planted incidents of the simulated week, of the right kind', () => {
    const logs = loadLogs();
    const fired = alerts(daily(logs), baselineOf(logs), loadRules());
    const on = (day: string, kind: string) => fired.filter((a) => a.window === day && a.kind === kind).map((a) => a.signal);
    expect(on('2026-06-11', 'operations')).toEqual(expect.arrayContaining(['badEnding', 'p95Ms'])); // A: provider
    expect(on('2026-06-12', 'quality')).toContain('dontKnow'); // B: capability gap
    expect(on('2026-06-13', 'quality')).toContain('flagged'); // C: ungrounded citation
    expect(fired.filter((a) => a.window <= '2026-06-10')).toEqual([]); // quiet baseline
  });
});

describe('06-feedback', () => {
  it('triage puts the ungrounded turn first, skips ops-only turns, keeps a random sample', () => {
    const picks = triage(loadLogs(), { sample: 3 });
    expect(picks[0]!.reasons).toContain('ungrounded-citation:order:HN-1010');
    expect(picks.some((p) => p.reasons.every((r) => r.startsWith('ending:') || r === 'thumbs-down'))).toBe(false);
    expect(picks.filter((p) => p.reasons.includes('random-sample'))).toHaveLength(3);
  });

  it('a draft cannot enter the dataset until a person writes expect', () => {
    const draft = draftCase(triage(loadLogs())[1]!, 'aggregation', 90);
    expect(schema.safeParse(draft).success).toBe(false);
  });

  it('the reviewed production cases are in the dataset, on one root', () => {
    const prod = loadMiniShopCases().filter((c) => c.source === 'production');
    expect(prod.map((c) => c.id)).toEqual(['aggregation-04', 'aggregation-05', 'aggregation-06']);
    expect(new Set(prod.map((c) => c.root))).toEqual(new Set(['prod:may-delivered']));
  });
});

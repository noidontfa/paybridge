import { describe, expect, it } from 'vitest';
import { coverageGaps, shareGap } from './coverage.ts';
import { caseSchema } from './schema.ts';
import { sideOf } from './split.ts';

const schema = caseSchema({
  families: ['lookup'], outcomes: ['answer', 'dont-know'], roles: ['USER'], scopes: ['a', 'b'],
  languages: ['en', 'vi'], proposals: ['cancel'], citationKinds: ['item'], tags: ['safety'], requirements: ['I1'],
});
const base = { id: 'lookup-01', family: 'lookup', language: 'en', question: 'q', principal: { role: 'USER', scope: 'a' }, covers: ['I1'], source: 'hand' };

describe('dataset template', () => {
  it('needs exactly one of outcome and proposal', () => {
    expect(schema.safeParse({ ...base, expect: {} }).success).toBe(false);
    expect(schema.safeParse({ ...base, expect: { outcome: 'answer' } }).success).toBe(true);
    expect(schema.safeParse({ ...base, expect: { outcome: 'answer', proposal: { action: 'cancel', target: 'item:1' } } }).success).toBe(false);
  });
  it('rejects citations of unknown kinds and cases that cover nothing', () => {
    expect(schema.safeParse({ ...base, expect: { outcome: 'answer', citations: ['order:1'] } }).success).toBe(false);
    expect(schema.safeParse({ ...base, covers: [], expect: { outcome: 'answer' } }).success).toBe(false);
  });
  it('reports gaps', () => {
    const cases = [{ lang: 'en' }, { lang: 'en' }, { lang: 'vi' }];
    expect(coverageGaps(cases, [{ id: 'vi', source: 's', min: 2, test: (c) => c.lang === 'vi' }])).toEqual([{ id: 'vi', source: 's', have: 1, min: 2 }]);
    expect(shareGap('vi', 's', cases, (c) => c.lang === 'vi', 0.5)).toEqual({ id: 'vi', source: 's', have: 1, min: 2 });
  });
  it('keeps a root on one side, always', () => {
    expect(sideOf({ id: 'x-01', root: 'r1' })).toBe(sideOf({ id: 'x-02', root: 'r1' }));
    expect(sideOf({ id: 'x-01' })).toBe(sideOf({ id: 'x-01' }));
  });
});

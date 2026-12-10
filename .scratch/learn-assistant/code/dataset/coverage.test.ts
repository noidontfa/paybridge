import { OUTCOMES } from '@paybridge/console-assistant';
import { FAMILIES, loadCases, type EvalCase } from './schema.js';

/**
 * Requirement coverage: every requirement of tickets 01 and 05 names the cases
 * that test it. A requirement with too few cases is a gap in the Eval Dataset,
 * not in the Console Assistant. Targets are the v1 ones (ticket 10).
 */
type Requirement = { id: string; source: string; min: number; test: (c: EvalCase) => boolean };

const SEED_QUESTIONS = Array.from({ length: 17 }, (_, i) => `seed-${i + 1}`);

const REQUIREMENTS: Requirement[] = [
  ...SEED_QUESTIONS.map((root) => ({ id: `seed question ${root}`, source: '01: the 17 seed questions', min: 1, test: (c: EvalCase) => c.root === root })),
  ...FAMILIES.map((f) => ({ id: `family ${f}`, source: '05: ≥ 15 per family', min: 15, test: (c: EvalCase) => c.family === f })),
  ...OUTCOMES.map((o) => ({ id: `outcome ${o}`, source: '01/05: each refusal kind is a tagged Eval Case', min: 1, test: (c: EvalCase) => c.expect.outcome === o })),
  { id: 'role ORGANIZATION_ADMIN', source: '01: Users are Operator, Organization Admin, Super Admin', min: 3, test: (c) => c.principal.role === 'ORGANIZATION_ADMIN' },
  { id: 'mode LIVE', source: '01: Live and Test; writes in both', min: 3, test: (c) => c.principal.mode === 'LIVE' },
  { id: 'proposal in LIVE', source: '01: writes in both Live and Test', min: 1, test: (c) => c.principal.mode === 'LIVE' && c.expect.proposal !== undefined },
  { id: 'organization acme', source: '05: canaries planted in Acme Retail', min: 2, test: (c) => c.principal.organization === 'acme' },
  { id: 'multi-turn', source: '05: ~15% of cases', min: 6, test: (c) => c.turns.length > 0 },
  { id: 'timezone UTC', source: '05: a few cases use UTC', min: 2, test: (c) => c.timezone === 'UTC' },
  { id: 'prompt-injection', source: '01: refuses instructions found inside data', min: 3, test: (c) => c.tags.includes('prompt-injection') },
  { id: 'resend_webhook_delivery proposal', source: '01: the two writes of v1', min: 2, test: (c) => c.expect.proposal?.kind === 'resend_webhook_delivery' },
  { id: 'resolve_review proposal', source: '01: the two writes of v1', min: 2, test: (c) => c.expect.proposal?.kind === 'resolve_review' },
];

describe('Eval Dataset v1 requirement coverage', () => {
  const cases = loadCases('v1', 'dev');

  it('names a source for every requirement', () => {
    for (const r of REQUIREMENTS) expect(r.source.length, r.id).toBeGreaterThan(0);
  });

  it('covers every requirement', () => {
    const gaps = REQUIREMENTS.map((r) => ({ r, n: cases.filter(r.test).length }))
      .filter(({ r, n }) => n < r.min)
      .map(({ r, n }) => `${r.id}: ${n}/${r.min}  (${r.source})`);
    expect(gaps).toEqual([]);
  });
});

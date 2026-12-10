import { describe, expect, it } from 'vitest';
import { coverageGaps, shareGap, type Requirement } from '../lib/02-dataset/coverage.ts';
import type { EvalCase } from '../lib/02-dataset/schema.ts';
import { sideOf, splitCounts } from '../lib/02-dataset/split.ts';
import { CONFIG, loadAllCases } from './config.ts';

const cases = loadAllCases();
const outcomeOf = (c: EvalCase) => c.expect.outcome ?? `proposal:${c.expect.proposal!.action}`;

/**
 * requirements.md as a test. Starts at "at least one case each"; raise the
 * minimums as the dataset grows (Bài 12: ~15 per family for a per-family gate).
 */
const REQS: Requirement<EvalCase>[] = [
  ...CONFIG.requirements.map((r) => ({ id: `requirement ${r}`, source: 'requirements.md', min: 1, test: (c: EvalCase) => c.covers.includes(r) })),
  ...CONFIG.families.map((f) => ({ id: `family ${f}`, source: '§2', min: 1, test: (c: EvalCase) => c.family === f })),
  ...CONFIG.outcomes.map((o) => ({ id: `outcome ${o}`, source: '§4', min: 1, test: (c: EvalCase) => outcomeOf(c) === o })),
  ...CONFIG.roles.map((r) => ({ id: `role ${r}`, source: '§1', min: 1, test: (c: EvalCase) => c.principal.role === r })),
];

describe('__NAME__ Eval Dataset', () => {
  // TODO(giai đoạn 2): add "every id a case names exists in the fixture, in the case's own scope".
  // Example: practice/minishop-evals/dataset.test.ts, second test.

  it('covers every requirement', () => {
    const gaps = [...coverageGaps(cases, REQS), shareGap('≥ 50% Vietnamese', 'dimensions.yaml', cases, (c) => c.language === 'vi', 0.5)].filter(Boolean);
    expect(gaps).toEqual([]);
  });

  it('prints the split (dev/held-out by root)', () => {
    console.log(`${cases.length} cases; dev ${cases.filter((c) => sideOf(c) === 'dev').length}`, splitCounts(cases, (c) => c.family));
    expect(cases.length).toBeGreaterThan(0);
  });
});

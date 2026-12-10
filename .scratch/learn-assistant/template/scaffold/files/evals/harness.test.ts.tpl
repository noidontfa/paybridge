import { describe, expect, it } from 'vitest';
import { runEval } from '../lib/03-eval/runner.ts';
import { scorecard } from '../lib/03-eval/scorecard.ts';
import { loadAllCases } from './config.ts';
import { GATES, GRADE } from './eval-config.ts';
import { oracle } from './oracle.ts';

describe('__NAME__ harness', () => {
  it('the oracle passes every case: grader, format and cases agree', async () => {
    const s = scorecard(await runEval(loadAllCases(), oracle, GRADE, { runs: 1 }), GATES);
    expect(s.cases.filter((c) => c.passes === 0).map((c) => c.id)).toEqual([]);
  });
});

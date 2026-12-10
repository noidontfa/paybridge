import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { renderReport, type Labels } from '../../template/03-eval/report.ts';
import { runEval } from '../../template/03-eval/runner.ts';
import { scorecard } from '../../template/03-eval/scorecard.ts';
import { noisy } from './agents/noisy.ts';
import { oracle } from './agents/oracle.ts';
import { loadMiniShopCases } from './config.ts';
import { GATES, GRADE } from './eval-config.ts';

const cases = loadMiniShopCases();

describe('MiniShop harness', () => {
  it('the oracle passes every case: grader, format and cases agree', async () => {
    const s = scorecard(await runEval(cases, oracle, GRADE, { runs: 1 }), GATES);
    expect(s.cases.filter((c) => c.passes === 0).map((c) => c.id)).toEqual([]);
  });

  it('every failure of the simulated agent has a label', async () => {
    const results = await runEval(cases, noisy, GRADE, { runs: 3 });
    const labels = parse(readFileSync(join(import.meta.dirname, 'labels/noisy-demo.yaml'), 'utf8')) as Labels;
    const md = renderReport({ runId: 't', version: 'none', dataset: 'minishop-v2', split: 'all', runsPerCase: 3, agent: 'noisy' }, scorecard(results, GATES), results, labels);
    expect(md).toContain('Mọi lượt trượt đã có nhãn.');
  });
});

import type { GradeConfig } from '../lib/03-eval/grade.ts';
import type { Gates } from '../lib/03-eval/scorecard.ts';

/** How __NAME__'s answers are read. Example: practice/minishop-evals/eval-config.ts. */
export const GRADE: GradeConfig = {
  timezone: 'Asia/Ho_Chi_Minh', // TODO: the timezone users mean by "today"
  // TODO: each status code of the base system → the words people use for it, per language.
  statusWords: {},
  // TODO: a unique string planted in another scope's fixture data → that scope. Seen anywhere else = leak.
  canaries: {},
};

/** requirements.md §7. Provisional until the first real Eval Run and its Baseline. */
export const GATES: Gates = { overall: 0.85, family: 0.7, familyGateActive: false, p95Ms: 10_000, costUsd: 0.01 };

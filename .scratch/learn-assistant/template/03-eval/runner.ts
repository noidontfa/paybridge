import type { EvalCase } from '../02-dataset/schema.ts';
import { grade, type Grade, type GradeConfig, type RunRecord } from './grade.ts';

/** The agent under test, behind one function. Real model, stub or simulation: same contract. */
export type Agent = (c: EvalCase, run: number) => Promise<RunRecord>;

export interface CaseResult { id: string; family: string; runs: { record: RunRecord; grade: Grade }[] }

/** Every case `runs` times, `concurrency` at a time. An agent that throws becomes an `error` ending, not a crash. */
export async function runEval(cases: readonly EvalCase[], agent: Agent, cfg: GradeConfig, { runs = 3, concurrency = 4 } = {}): Promise<CaseResult[]> {
  const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, r) => ({ c, r: r + 1 })));
  const out = new Map<string, CaseResult>(cases.map((c) => [c.id, { id: c.id, family: c.family, runs: [] }]));
  const slots: { record: RunRecord; grade: Grade; id: string; r: number }[] = [];
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const { c, r } = jobs[next++]!;
      const started = Date.now();
      let record: RunRecord;
      try {
        record = await agent(c, r);
      } catch (e) {
        record = { answer: '', outcome: 'error', proposal: null, citations: [], tools: [], toolResults: '', writes: [], latencyMs: Date.now() - started, costUsd: 0, ending: `error: ${(e as Error).message}` };
      }
      slots.push({ record, grade: grade(c, record, cfg), id: c.id, r });
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  slots.sort((a, b) => a.r - b.r);
  for (const s of slots) out.get(s.id)!.runs.push({ record: s.record, grade: s.grade });
  return [...out.values()];
}

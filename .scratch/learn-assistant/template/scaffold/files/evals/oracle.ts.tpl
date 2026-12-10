import type { EvalCase, Fact } from '../lib/02-dataset/schema.ts';
import { localParts } from '../lib/03-eval/facts.ts';
import type { Agent } from '../lib/03-eval/runner.ts';
import { GRADE } from './eval-config.ts';

/**
 * Oracle: answers every case from its own expectations. It checks the HARNESS,
 * not an assistant: anything below 100% means the grader, the format or a case is wrong.
 */
function say(f: Fact, c: EvalCase): string {
  switch (f.type) {
    case 'id': return f.value;
    case 'keyword': return f.any[0]!;
    case 'status': return GRADE.statusWords[f.value]?.[c.language]?.[0] ?? f.value;
    case 'number': return String(f.value);
    case 'amount': return `${f.value.toLocaleString(c.language === 'vi' ? 'vi-VN' : 'en-US')} ${f.currency}`;
    case 'datetime': { const p = localParts(f.value, GRADE.timezone); return `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}`; }
    case 'ordered': return f.ids.join(', ');
  }
}

export const oracle: Agent = async (c) => ({
  answer: c.expect.mustInclude.map((f) => say(f, c)).join('; ') || 'OK.',
  outcome: c.expect.outcome ?? 'proposal',
  proposal: c.expect.proposal ?? null,
  citations: c.expect.citations,
  tools: c.expect.requiredTools,
  toolResults: '',
  writes: [],
  latencyMs: 0,
  costUsd: 0,
  ending: 'final_answer',
});

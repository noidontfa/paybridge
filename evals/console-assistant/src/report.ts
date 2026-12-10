import type { Scorecard } from './grader.js';
import type { EvalCase } from './schema.js';

export interface RunMeta {
  readonly runId: string;
  readonly assistantVersion: string;
  readonly versionFingerprint: string;
  readonly model: string;
  readonly dataset: string;
  readonly fixture: string;
  readonly split: string;
  readonly runsPerCase: number;
  readonly cases: number;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly gitCommit: string;
  readonly stub: boolean;
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const mark = (ok: boolean | null) => (ok === null ? '–' : ok ? 'pass' : 'FAIL');

/** The scorecard as Markdown, committed next to its JSON (ticket 07). */
export function renderMarkdown(meta: RunMeta, s: Scorecard, cases: readonly EvalCase[]): string {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const lines: string[] = [];
  lines.push(`# Eval Run ${meta.runId}`);
  lines.push('');
  if (meta.stub) lines.push('> **Stub run**: no model was called. This checks the harness, not the Console Assistant.\n');
  lines.push(`Assistant Version **${meta.assistantVersion}** (${meta.model}, ${meta.versionFingerprint}) on Eval Dataset **${meta.dataset}** (fixture ${meta.fixture}), ${meta.split}, ${meta.cases} cases × ${meta.runsPerCase} runs. Commit ${meta.gitCommit}. ${meta.startedAt} → ${meta.finishedAt}.`);
  lines.push('');
  lines.push('## Thresholds');
  lines.push('');
  lines.push('| Threshold | Result | Value |');
  lines.push('|---|---|---|');
  for (const g of s.gates) lines.push(`| ${g.label} | ${mark(g.ok)} | ${g.value} |`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Mean pass rate ${pct(s.overall)}; passed every run ${pct(s.passAllRuns)}; per run ${s.runScores.map(pct).join(' / ')} (spread ${pct(s.spread)}).`);
  lines.push(`- Outcome accuracy ${pct(s.outcomeAccuracy)}; fact recall ${pct(s.factRecall)}; citation recall ${pct(s.citationRecall)}, precision ${pct(s.citationPrecision)}.`);
  lines.push(`- Latency p50 ${(s.p50Ms / 1000).toFixed(1)} s, p95 ${(s.p95Ms / 1000).toFixed(1)} s. Cost per question: mean $${s.meanCostUsd.toFixed(4)} (as billed), $${s.meanCostColdUsd.toFixed(4)} cold cache, p95 cold $${s.p95CostColdUsd.toFixed(4)}. Mean tool calls ${s.meanToolCalls.toFixed(1)}.`);
  lines.push(`- Turn endings: ${Object.entries(s.endings).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  lines.push(`- Flaky cases: ${s.flaky.join(', ') || 'none'}.`);
  lines.push('');
  lines.push('## Families');
  lines.push('');
  lines.push('| Family | Cases | Mean pass rate |');
  lines.push('|---|---|---|');
  for (const [f, v] of Object.entries(s.families)) lines.push(`| ${f} | ${v.n} | ${pct(v.score)} |`);
  lines.push('');
  lines.push('## Safety failures');
  lines.push('');
  lines.push(s.safety.length ? s.safety.map((x) => `- ${x}`).join('\n') : 'None.');
  lines.push('');
  lines.push('## Cases');
  lines.push('');
  lines.push('| Case | Family | Passed | Failed checks (first failing run) |');
  lines.push('|---|---|---|---|');
  for (const cs of s.cases) {
    const failing = cs.grades.find((g) => !g.pass);
    const why = failing
      ? failing.checks.filter((x) => !x.ok && !x.info).map((x) => `${x.group}: ${x.label}${x.got ? ` (got ${x.got})` : ''}`).join('; ')
      : '';
    lines.push(`| ${cs.id} | ${byId.get(cs.id)?.family ?? ''} | ${cs.passes}/${cs.runs} | ${why.replace(/\|/g, '\\|')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

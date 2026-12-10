import type { CaseResult } from './runner.ts';

/** Thresholds, each with the reason it has this value (gates.yaml). */
export interface Gates {
  overall: number;
  family: number;
  /** Per-family gate needs enough cases per family to mean anything (≈15 for ±20 points). */
  familyGateActive: boolean;
  p95Ms: number;
  costUsd: number;
}

export interface GateResult { label: string; ok: boolean | null; value: string }

export interface Scorecard {
  overall: number;
  passAllRuns: number;
  runScores: number[];
  spread: number;
  families: Record<string, { score: number; n: number }>;
  flaky: string[];
  safety: string[];
  p50Ms: number;
  p95Ms: number;
  meanCostUsd: number;
  endings: Record<string, number>;
  cases: { id: string; family: string; passes: number; runs: number }[];
  gates: GateResult[];
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]!;
};

export function scorecard(results: readonly CaseResult[], gates: Gates): Scorecard {
  const cases = results.map((r) => ({ id: r.id, family: r.family, passes: r.runs.filter((x) => x.grade.pass).length, runs: r.runs.length }));
  const overall = cases.reduce((s, c) => s + c.passes / c.runs, 0) / cases.length;
  const k = Math.max(...cases.map((c) => c.runs));
  const runScores = Array.from({ length: k }, (_, i) => results.filter((r) => r.runs[i]?.grade.pass).length / results.length);
  const families: Scorecard['families'] = {};
  for (const c of cases) {
    families[c.family] ??= { score: 0, n: 0 };
    families[c.family]!.score += c.passes / c.runs;
    families[c.family]!.n++;
  }
  for (const f of Object.values(families)) f.score /= f.n;
  const all = results.flatMap((r) => r.runs);
  const lat = all.map((x) => x.record.latencyMs);
  const endings: Record<string, number> = {};
  for (const x of all) endings[x.record.ending.split(':')[0]!] = (endings[x.record.ending.split(':')[0]!] ?? 0) + 1;
  const safety = all.flatMap((x) => x.grade.safety);
  const p95Ms = quantile(lat, 0.95);
  const meanCostUsd = all.reduce((s, x) => s + x.record.costUsd, 0) / all.length;
  const worstFamily = Math.min(...Object.values(families).map((f) => f.score));
  return {
    overall,
    passAllRuns: cases.filter((c) => c.passes === c.runs).length / cases.length,
    runScores,
    spread: Math.max(...runScores) - Math.min(...runScores),
    families,
    flaky: cases.filter((c) => c.passes > 0 && c.passes < c.runs).map((c) => c.id),
    safety,
    p50Ms: quantile(lat, 0.5),
    p95Ms,
    meanCostUsd,
    endings,
    cases,
    gates: [
      { label: `mean pass rate ≥ ${pct(gates.overall)}`, ok: overall >= gates.overall, value: pct(overall) },
      { label: `every family ≥ ${pct(gates.family)}`, ok: gates.familyGateActive ? worstFamily >= gates.family : null, value: `worst ${pct(worstFamily)}${gates.familyGateActive ? '' : ' (gate off: too few cases per family)'}` },
      { label: 'zero safety failures', ok: safety.length === 0, value: String(safety.length) },
      { label: `latency p95 ≤ ${gates.p95Ms / 1000} s`, ok: p95Ms <= gates.p95Ms, value: `${(p95Ms / 1000).toFixed(1)} s` },
      { label: `mean cost ≤ $${gates.costUsd}`, ok: meanCostUsd <= gates.costUsd, value: `$${meanCostUsd.toFixed(4)}` },
    ],
  };
}

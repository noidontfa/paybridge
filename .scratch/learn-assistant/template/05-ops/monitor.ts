import type { TurnLog } from './log.ts';

/** Signals per window (Bài 6): quality, operations, cost, users. Each is a rate or a quantile of TurnLog fields. */
export interface Signals {
  window: string;
  turns: number;
  badEnding: number;
  p95Ms: number;
  meanCostUsd: number;
  toolErrorTurns: number;
  flagged: number;
  dontKnow: number;
  downRate: number | null;
  feedbackCount: number;
  confirmRate: number | null;
}

export interface AlertRule {
  signal: keyof Omit<Signals, 'window' | 'turns' | 'feedbackCount'>;
  /** Fire when the value is above `max`... */
  max?: number;
  /** ...or above `ratio` × the baseline window's value. */
  ratio?: number;
  /** Ignore windows with fewer turns (noise, Bài 3). */
  minTurns: number;
  /** Where to look first: quality (Eval Run), operations (provider, API), users (feedback). */
  kind: 'quality' | 'operations' | 'users';
}

export interface Alert { window: string; signal: string; value: number; limit: number; kind: AlertRule['kind'] }

const q = (xs: number[], p: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil(p * xs.length) - 1)]! : 0);
const rate = (n: number, d: number) => (d ? n / d : 0);

export function signals(window: string, logs: readonly TurnLog[]): Signals {
  const n = logs.length;
  const fb = logs.filter((l) => l.feedback);
  const proposals = logs.filter((l) => l.proposal && l.confirmed !== null);
  return {
    window, turns: n,
    badEnding: rate(logs.filter((l) => l.ending !== 'final_answer').length, n),
    p95Ms: q(logs.map((l) => l.latencyMs), 0.95),
    meanCostUsd: rate(logs.reduce((s, l) => s + l.costUsd, 0), n),
    toolErrorTurns: rate(logs.filter((l) => l.toolErrors > 0).length, n),
    flagged: rate(logs.filter((l) => l.flags.some((f) => !f.startsWith('ending:'))).length, n),
    dontKnow: rate(logs.filter((l) => l.outcome === 'dont-know').length, n),
    downRate: fb.length ? rate(fb.filter((l) => l.feedback === 'down').length, fb.length) : null,
    feedbackCount: fb.length,
    confirmRate: proposals.length ? rate(proposals.filter((l) => l.confirmed).length, proposals.length) : null,
  };
}

/** Group by day (UTC date of ts) and compute signals. */
export function daily(logs: readonly TurnLog[]): Signals[] {
  const by = new Map<string, TurnLog[]>();
  for (const l of logs) by.set(l.ts.slice(0, 10), [...(by.get(l.ts.slice(0, 10)) ?? []), l]);
  return [...by.entries()].sort().map(([d, ls]) => signals(d, ls));
}

export function alerts(windows: readonly Signals[], baseline: Signals, rules: readonly AlertRule[]): Alert[] {
  const out: Alert[] = [];
  for (const w of windows) {
    for (const r of rules) {
      const v = w[r.signal];
      if (v === null || w.turns < r.minTurns) continue;
      const base = baseline[r.signal];
      const limits = [r.max, r.ratio !== undefined && base !== null && base > 0 ? r.ratio * base : undefined].filter((x): x is number => x !== undefined);
      const limit = Math.min(...limits);
      if (limits.length && v > limit) out.push({ window: w.window, signal: r.signal, value: v, limit, kind: r.kind });
    }
  }
  return out;
}

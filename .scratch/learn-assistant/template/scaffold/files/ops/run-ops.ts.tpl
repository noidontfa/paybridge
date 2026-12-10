import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { TurnLog } from '../lib/05-ops/log.ts';
import { alerts, daily, signals, type AlertRule } from '../lib/05-ops/monitor.ts';
import { draftCase, draftsYaml } from '../lib/06-feedback/draft.ts';
import { triage } from '../lib/06-feedback/triage.ts';

/**
 * Turn logs (ops/logs/*.jsonl, one TurnLog per line, written by production with
 * lib/05-ops/log.ts) → daily signals, alerts, a triage list and draft cases.
 *   node ops/run-ops.ts [--baseline-days 3]
 */
const dir = import.meta.dirname;
const logDir = join(dir, 'logs');
mkdirSync(logDir, { recursive: true });
const logs: TurnLog[] = readdirSync(logDir).filter((f) => f.endsWith('.jsonl')).sort()
  .flatMap((f) => readFileSync(join(logDir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as TurnLog));
if (!logs.length) {
  console.log('no logs yet in ops/logs/*.jsonl');
  process.exit(0);
}
const days = daily(logs);
const baseDays = Number(process.argv[process.argv.indexOf('--baseline-days') + 1] ?? 3) || 3;
const cut = days[Math.min(baseDays, days.length) - 1]!.window;
const baseline = signals(`baseline (≤ ${cut})`, logs.filter((l) => l.ts.slice(0, 10) <= cut));
const rules = parse(readFileSync(join(dir, '../lib/05-ops/alerts.yaml'), 'utf8')) as AlertRule[];
const fired = alerts(days.filter((d) => d.window > cut), baseline, rules);
const picks = triage(logs, { sample: 5 });

const pct = (x: number | null) => (x === null ? '–' : `${(x * 100).toFixed(0)}%`);
writeFileSync(join(dir, 'ops-report.md'), [
  '# __NAME__ ops report', '',
  '| Day | Turns | Bad ending | p95 | Tool errors | Flagged | dont-know | Down |', '|---|---|---|---|---|---|---|---|',
  ...[baseline, ...days].map((s) => `| ${s.window} | ${s.turns} | ${pct(s.badEnding)} | ${(s.p95Ms / 1000).toFixed(1)} s | ${pct(s.toolErrorTurns)} | ${pct(s.flagged)} | ${pct(s.dontKnow)} | ${pct(s.downRate)} |`),
  '', '## Alerts', '', ...fired.map((a) => `- ${a.window} ${a.kind}: ${a.signal} ${a.value.toFixed(3)} > ${a.limit.toFixed(3)}`),
  '', '## Read these', '', ...picks.map((p) => `- ${p.log.turnId}: ${p.log.question} (${p.reasons.join(', ')})`), '',
].join('\n'));
mkdirSync(join(dir, 'drafts'), { recursive: true });
const toDraft = picks.filter((p) => p.reasons.some((r) => r !== 'random-sample' && !r.startsWith('ending:')));
writeFileSync(join(dir, 'drafts', 'production-drafts.yaml'), draftsYaml(toDraft.map((p, i) => draftCase(p, 'TODO-family', 80 + i))));
console.log(`${logs.length} turns, ${fired.length} alerts, ${picks.length} to read, ${toDraft.length} drafts`);

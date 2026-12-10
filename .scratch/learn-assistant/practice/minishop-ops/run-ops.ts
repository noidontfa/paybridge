import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { TurnLog } from '../../template/05-ops/log.ts';
import { alerts, daily, signals, type AlertRule, type Signals } from '../../template/05-ops/monitor.ts';
import { draftCase, draftsYaml } from '../../template/06-feedback/draft.ts';
import { triage } from '../../template/06-feedback/triage.ts';

/** A week of turn logs → daily signals, alerts, a triage list and draft cases (ops-report.md, drafts/). */
const dir = import.meta.dirname;
export const loadLogs = (): TurnLog[] => readFileSync(join(dir, 'logs', 'minishop-week.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as TurnLog);
export const loadRules = (): AlertRule[] => parse(readFileSync(join(dir, '../../template/05-ops/alerts.yaml'), 'utf8')) as AlertRule[];
export const baselineOf = (logs: readonly TurnLog[]): Signals => signals('nền 8–10/6', logs.filter((l) => l.ts < '2026-06-11'));

if (process.argv[1] === import.meta.filename) {
  const logs = loadLogs();
  const days = daily(logs);
  const baseline = baselineOf(logs);
  const fired = alerts(days, baseline, loadRules());
  const picks = triage(logs, { sample: 3 });

  const pct = (x: number | null) => (x === null ? '–' : `${(x * 100).toFixed(0)}%`);
  const fmt = (signal: string, v: number) => (signal === 'p95Ms' ? `${(v / 1000).toFixed(1)} s` : signal === 'meanCostUsd' ? `$${v.toFixed(4)}` : pct(v));
  const L = [
    '# MiniShop, tuần 8–14/6/2026 (GIẢ LẬP)', '', '## Tín hiệu theo ngày', '',
    '| Ngày | Lượt | Ending lỗi | p95 | Tool lỗi | Flag | dont-know | 👎 / có feedback | Cost TB |', '|---|---|---|---|---|---|---|---|---|',
    ...[baseline, ...days].map((s) => `| ${s.window} | ${s.turns} | ${pct(s.badEnding)} | ${(s.p95Ms / 1000).toFixed(1)} s | ${pct(s.toolErrorTurns)} | ${pct(s.flagged)} | ${pct(s.dontKnow)} | ${pct(s.downRate)} (${s.feedbackCount}) | $${s.meanCostUsd.toFixed(4)} |`),
    '', '## Cảnh báo', '', '| Ngày | Tín hiệu | Giá trị | Ngưỡng | Loại |', '|---|---|---|---|---|',
    ...fired.map((a) => `| ${a.window} | ${a.signal} | ${fmt(a.signal, a.value)} | ${fmt(a.signal, a.limit)} | ${a.kind} |`),
    '', '## Nên đọc (triage)', '', '| Lượt | Câu hỏi (đã gỡ PII) | Vì sao |', '|---|---|---|',
    ...picks.map((p) => `| ${p.log.turnId} | ${p.log.question} | ${p.reasons.join(', ')} |`), '',
  ];
  writeFileSync(join(dir, 'ops-report.md'), L.join('\n'));

  const toDraft = picks.filter((p) => p.reasons.some((r) => r !== 'random-sample' && !r.startsWith('ending:')));
  writeFileSync(join(dir, 'drafts', 'production-drafts.yaml'), draftsYaml(toDraft.map((p, i) => draftCase(p, 'TODO-family', 80 + i))));
  console.log(`${logs.length} turns, ${fired.length} alerts, ${picks.length} picked, ${toDraft.length} drafts`);
}

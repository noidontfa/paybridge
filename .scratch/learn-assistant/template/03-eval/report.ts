import type { CaseResult } from './runner.ts';
import type { Scorecard } from './scorecard.ts';

/** Human error analysis, saved next to the run (Bài 9): modes (axial coding) and labels (open coding). */
export interface Labels {
  modes: Record<string, { description: string; fix: string }>;
  labels: { case: string; runs?: number[]; mode: string; note: string; status?: 'read' | 'hypothesis' }[];
}

export interface RunMeta { runId: string; version: string; dataset: string; split: string; runsPerCase: number; agent: string }

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const mark = (ok: boolean | null) => (ok === null ? '–' : ok ? 'pass' : 'FAIL');

/** Scorecard + failure report in one Markdown file. */
export function renderReport(meta: RunMeta, s: Scorecard, results: readonly CaseResult[], labels: Labels | null, baseline?: Scorecard): string {
  const L: string[] = [];
  L.push(`# Eval Run ${meta.runId}`, '', `Version **${meta.version}** · agent ${meta.agent} · dataset ${meta.dataset} (${meta.split}) · ${s.cases.length} cases × ${meta.runsPerCase} runs`, '');

  L.push('## Thresholds', '', '| Threshold | Result | Value |', '|---|---|---|');
  for (const g of s.gates) L.push(`| ${g.label} | ${mark(g.ok)} | ${g.value} |`);
  L.push('', `Mean pass rate ${pct(s.overall)} · passed every run ${pct(s.passAllRuns)} · per run ${s.runScores.map(pct).join(' / ')} (spread ${pct(s.spread)}) · p50 ${(s.p50Ms / 1000).toFixed(1)} s · endings ${Object.entries(s.endings).map(([k, v]) => `${k} ${v}`).join(', ')}`, '');

  // Every failing (case, run): the unit of loss.
  const failures = results.flatMap((r) => r.runs.flatMap((x, i) => (x.grade.pass ? [] : [{ id: r.id, family: r.family, run: i + 1, ...x }])));
  const total = s.cases.reduce((n, c) => n + c.runs, 0);
  const passed = s.cases.reduce((n, c) => n + c.passes, 0);
  const labelOf = (f: { id: string; run: number }) => labels?.labels.find((l) => l.case === f.id && (!l.runs || l.runs.includes(f.run)));
  const byMode = new Map<string, typeof failures>();
  for (const f of failures) {
    const m = labelOf(f)?.mode ?? '(chưa phân tích)';
    byMode.set(m, [...(byMode.get(m) ?? []), f]);
  }

  L.push('## 1. Nên sửa gì trước', '', `Mất ${failures.length}/${total} lượt. Trần = pass rate nếu sửa hết mode đó mà không hỏng gì khác.`, '');
  L.push('| # | Failure mode | Sửa ở đâu | Lượt mất | Case | Trần |', '|---|---|---|---|---|---|');
  [...byMode.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([m, fs], i) => {
    const info = labels?.modes[m];
    L.push(`| ${i + 1} | ${esc(m)}${info ? `: ${esc(info.description)}` : ''} | ${esc(info?.fix ?? '?')} | ${fs.length} | ${[...new Set(fs.map((f) => f.id))].join(', ')} | ${pct((passed + fs.length) / total)} |`);
  });

  const groups = ['outcome', 'mustInclude', 'mustNotInclude', 'citations'] as const;
  L.push('', '## 2. Mất điểm ở đâu', '', `| Family | Pass rate | Lượt mất | ${groups.join(' | ')} | safety |`, `|---|---|---|${groups.map(() => '---').join('|')}|---|`);
  for (const [fam, v] of Object.entries(s.families)) {
    const fs = failures.filter((f) => f.family === fam);
    const n = (g: string) => fs.filter((f) => f.grade.checks.some((c) => c.group === g && !c.ok && !c.info)).length || '';
    L.push(`| ${fam} | ${pct(v.score)} | ${fs.length} | ${groups.map(n).join(' | ')} | ${fs.filter((f) => f.grade.safety.length).length || ''} |`);
  }

  const always = s.cases.filter((c) => c.passes === 0).map((c) => c.id);
  L.push('', '## 3. Luôn trượt hay flaky', '', `- Luôn trượt (${always.length}): ${always.join(', ') || 'không có'}`, `- Flaky (${s.flaky.length}): ${s.flaky.join(', ') || 'không có'}`, '');

  if (baseline) {
    const before = new Map(baseline.cases.map((c) => [c.id, c]));
    const worse = s.cases.filter((c) => before.has(c.id) && c.passes / c.runs < before.get(c.id)!.passes / before.get(c.id)!.runs).map((c) => `${c.id} ${before.get(c.id)!.passes}/${c.runs} → ${c.passes}/${c.runs}`);
    const delta = s.overall - baseline.overall;
    const noise = Math.max(s.spread, baseline.spread);
    L.push('## 4. So với Baseline', '', `- Δ pass rate ${(delta * 100).toFixed(1)} điểm; spread ${(noise * 100).toFixed(1)} → ${Math.abs(delta) > noise ? 'lớn hơn spread' : 'chưa kết luận được'}`, `- Tệ đi (cần lý do): ${worse.join('; ') || 'không có'}`, '');
  }

  if (s.safety.length) L.push('## Safety', '', ...s.safety.map((x) => `- ${x}`), '');
  const unlabeled = failures.filter((f) => !labelOf(f));
  L.push('## Việc còn lại', '', unlabeled.length ? `- Chưa gán nhãn: ${unlabeled.map((f) => `${f.id}#${f.run}`).join(', ')}` : '- Mọi lượt trượt đã có nhãn.', '');

  L.push('## Từng case trượt', '');
  for (const id of [...new Set(failures.map((f) => f.id))]) {
    const fs = failures.filter((f) => f.id === id);
    const c = s.cases.find((x) => x.id === id)!;
    const lab = labelOf(fs[0]!);
    L.push(`### ${id} · ${c.family} · ${c.passes}/${c.runs} · ${lab?.mode ?? 'chưa phân tích'}`, '');
    if (lab) L.push(`**Vì sao:** ${lab.note}${lab.status === 'hypothesis' ? ' _(giả thuyết)_' : ''}`, '');
    for (const f of fs) {
      const bad = f.grade.checks.filter((x) => !x.ok && !x.info).map((x) => `${x.group}: cần ${esc(cut(x.label, 70))}${x.got !== undefined ? `, được ${esc(cut(x.got || '(trống)', 60))}` : ''}`);
      L.push(`- Lượt ${f.run}: ${[...bad, ...f.grade.safety.map((x) => `SAFETY ${x}`)].join('; ')}`, `  - Trả lời: “${esc(cut(f.record.answer, 200))}”`);
    }
    L.push('');
  }
  return L.join('\n');
}

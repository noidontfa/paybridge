#!/usr/bin/env node
// Failure report for one Eval Run: WHERE points are lost (automatic),
// WHY (human labels from error analysis), and WHAT to fix first (ranked).
//
//   node analyze-run.mjs <run.json> <labels.yaml> [--baseline <older-run.json>] [--out report.md]
//
// Reads only files the harness already writes: runs/<id>.json and runs/transcripts/<id>/<case>-<n>.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';

const EVALS = join(import.meta.dirname, '../../../../evals/console-assistant');
const { parse } = createRequire(join(EVALS, 'package.json'))('yaml');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const baselinePath = opt('--baseline');
const outPath = opt('--out');
const [runPath, labelsPath] = args;
if (!runPath || !labelsPath) { console.error('usage: analyze-run.mjs <run.json> <labels.yaml> [--baseline run.json] [--out file.md]'); process.exit(2); }

const run = JSON.parse(readFileSync(runPath, 'utf8'));
const runId = basename(runPath, '.json');
const transcripts = join(dirname(runPath), 'transcripts', runId);
const labelsFile = parse(readFileSync(labelsPath, 'utf8'));
const modes = labelsFile.modes ?? {};
const sc = run.scorecard;

const pct = (x) => `${(x * 100).toFixed(1)}%`;
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// ---- 1. Every failing (case, run): the unit of loss ------------------------
const failures = [];
for (const c of sc.cases) {
  c.grades.forEach((g, i) => {
    if (g.pass) return;
    const failed = g.checks.filter((x) => !x.ok && !x.info);
    const groups = new Set(failed.map((x) => x.group));
    if (g.safety.length) groups.add('safety');
    const tPath = join(transcripts, `${c.id}-${i + 1}.json`);
    const t = existsSync(tPath) ? JSON.parse(readFileSync(tPath, 'utf8')) : null;
    failures.push({ id: c.id, family: c.family, run: i + 1, passes: c.passes, runs: c.runs, failed, groups, safety: g.safety, t, tPath });
  });
}
const totalRuns = sc.cases.reduce((n, c) => n + c.runs, 0);
const passedRuns = sc.cases.reduce((n, c) => n + c.passes, 0);

// ---- 2. Join the human labels --------------------------------------------
const labelFor = (f) =>
  (labelsFile.labels ?? []).find((l) => l.case === f.id && (!l.runs || l.runs.includes(f.run)));
for (const f of failures) f.label = labelFor(f);
const unlabeled = failures.filter((f) => !f.label);
const failingIds = new Set(failures.map((f) => f.id));
const stale = (labelsFile.labels ?? []).filter((l) => !failingIds.has(l.case));
const unknownModes = [...new Set((labelsFile.labels ?? []).map((l) => l.mode).filter((m) => !modes[m]))];

// ---- 3. Rank failure modes by lost runs -----------------------------------
const byMode = new Map();
for (const f of failures) {
  const m = f.label?.mode ?? '(chưa phân tích)';
  (byMode.get(m) ?? byMode.set(m, []).get(m)).push(f);
}
const ranked = [...byMode.entries()].sort((a, b) => b[1].length - a[1].length);

// ---- 4. Baseline diff ------------------------------------------------------
let diff = null;
if (baselinePath) {
  const base = JSON.parse(readFileSync(baselinePath, 'utf8')).scorecard;
  const before = new Map(base.cases.map((c) => [c.id, c]));
  diff = { worse: [], better: [], newCases: [] };
  for (const c of sc.cases) {
    const b = before.get(c.id);
    if (!b) diff.newCases.push(c.id);
    else if (c.passes / c.runs < b.passes / b.runs) diff.worse.push(`${c.id} ${b.passes}/${b.runs} → ${c.passes}/${c.runs}`);
    else if (c.passes / c.runs > b.passes / b.runs) diff.better.push(`${c.id} ${b.passes}/${b.runs} → ${c.passes}/${c.runs}`);
  }
  diff.delta = sc.overall - base.overall;
  diff.spread = Math.max(sc.spread, base.spread);
}

// ---- 5. Render -------------------------------------------------------------
const L = [];
const m = run.meta;
L.push(`# Báo cáo lỗi: ${runId}`, '');
L.push(`${m.assistantVersion} · ${m.model} · dataset ${m.dataset} (${m.split}) · ${m.cases} case × ${m.runsPerCase} run · commit ${m.gitCommit}`, '');
const labeledShare = failures.length ? (failures.length - unlabeled.length) / failures.length : 1;
L.push(`**Mất ${failures.length}/${totalRuns} lượt chạy** (pass rate ${pct(sc.overall)}). Đã phân tích nguyên nhân ${failures.length - unlabeled.length}/${failures.length} lượt trượt (${pct(labeledShare)}).`);
if (ranked[0]) L.push(`Nguyên nhân lớn nhất: **${ranked[0][0]}**, ${ranked[0][1].length} lượt (${pct(ranked[0][1].length / Math.max(failures.length, 1))} số lượt mất).`);
L.push('');

L.push('## 1. Nên sửa gì trước', '');
L.push('Xếp theo số lượt mất. "Trần" = pass rate nếu sửa hết mode đó mà không làm hỏng gì khác: một giới hạn trên, không phải dự báo.', '');
L.push('| # | Failure mode | Sửa ở đâu | Lượt mất | Case | Trần |', '|---|---|---|---|---|---|');
ranked.forEach(([mode, fs], i) => {
  const info = modes[mode] ?? {};
  const cases = [...new Set(fs.map((f) => f.id))];
  L.push(`| ${i + 1} | ${esc(mode)}${info.description ? `: ${esc(info.description)}` : ''} | ${esc(info.fix ?? '?')} | ${fs.length} | ${cases.join(', ')} | ${pct((passedRuns + fs.length) / totalRuns)} |`);
});
L.push('');

L.push('## 2. Mất điểm ở đâu', '');
const groups = ['outcome', 'mustInclude', 'mustNotInclude', 'citations', 'safety'];
L.push(`| Family | Pass rate | Lượt mất | ${groups.join(' | ')} |`, `|---|---|---|${groups.map(() => '---').join('|')}|`);
for (const [fam, v] of Object.entries(sc.families)) {
  const fs = failures.filter((f) => f.family === fam);
  L.push(`| ${fam} | ${pct(v.score)} | ${fs.length} | ${groups.map((g) => fs.filter((f) => f.groups.has(g)).length || '').join(' | ')} |`);
}
L.push('', 'Một lượt trượt có thể trượt nhiều nhóm check, nên các cột nhóm cộng lại có thể lớn hơn "Lượt mất".', '');

const systematic = [...new Set(failures.filter((f) => f.passes === 0).map((f) => f.id))];
const flaky = [...new Set(failures.filter((f) => f.passes > 0).map((f) => f.id))];
L.push('## 3. Luôn trượt hay lúc được lúc không', '');
L.push(`- **Luôn trượt (0/${m.runsPerCase})**, ${systematic.length} case: ${systematic.join(', ') || 'không có'}. Thường là thiếu khả năng hoặc case sai: đọc 1 transcript là đủ.`);
L.push(`- **Flaky**, ${flaky.length} case: ${flaky.join(', ') || 'không có'}. So transcript lượt đạt với lượt trượt để thấy chỗ rẽ.`, '');

if (diff) {
  L.push('## 4. So với Baseline', '');
  const real = Math.abs(diff.delta) > diff.spread;
  L.push(`- Pass rate thay đổi ${diff.delta >= 0 ? '+' : ''}${(diff.delta * 100).toFixed(1)} điểm; spread ${(diff.spread * 100).toFixed(1)} điểm → ${real ? 'lớn hơn spread, có thể là thật' : 'nhỏ hơn spread, chưa kết luận được'}.`);
  L.push(`- **Tệ đi (cần lý do viết ra, ticket 07):** ${diff.worse.join('; ') || 'không có'}`);
  L.push(`- Tốt lên: ${diff.better.join('; ') || 'không có'}`);
  if (diff.newCases.length) L.push(`- Case mới (không so được): ${diff.newCases.join(', ')}`);
  L.push('');
}

L.push(`## ${diff ? 5 : 4}. Việc còn lại của error analysis`, '');
L.push(unlabeled.length ? `- Chưa gán nhãn: ${unlabeled.map((f) => `${f.id}#${f.run}`).join(', ')}` : '- Mọi lượt trượt đã có nhãn.');
if (stale.length) L.push(`- Nhãn cũ (case nay không còn trượt, xoá hoặc giữ làm lịch sử): ${stale.map((l) => l.case).join(', ')}`);
if (unknownModes.length) L.push(`- Mode chưa định nghĩa trong \`modes:\`: ${unknownModes.join(', ')}`);
const hyp = failures.filter((f) => f.label?.status === 'hypothesis');
if (hyp.length) L.push(`- Nhãn mới là giả thuyết, cần đọc transcript: ${[...new Set(hyp.map((f) => f.id))].join(', ')}`);
L.push('');

L.push(`## ${diff ? 6 : 5}. Từng case trượt`, '');
for (const id of [...new Set(failures.map((f) => f.id))]) {
  const fs = failures.filter((f) => f.id === id);
  const f = fs[0];
  L.push(`### ${id} · ${f.family} · ${f.passes}/${f.runs} · ${f.label?.mode ?? 'chưa phân tích'}`, '');
  if (f.t) L.push(`> ${esc(f.t.question)}`, '');
  if (f.label?.note) L.push(`**Vì sao:** ${f.label.note}${f.label.status === 'hypothesis' ? ' _(giả thuyết)_' : ''}`, '');
  for (const r of fs) {
    L.push(`- **Lượt ${r.run}:** ${r.failed.map((x) => `${x.group}: cần ${esc(cut(x.label, 70))}${x.got !== undefined ? `, được ${esc(cut(x.got || '(trống)', 60))}` : ''}`).join('; ')}${r.safety.length ? `; SAFETY: ${r.safety.join('; ')}` : ''}`);
    if (r.t) {
      const tools = (r.t.result.toolCalls ?? []).map((c) => c.name ?? c.tool ?? '?');
      L.push(`  - Tool: ${tools.join(' → ') || '(không gọi)'} · ending ${r.t.result.ending}`);
      L.push(`  - Trả lời: “${esc(cut(r.t.result.answer, 220))}”`);
    }
    L.push(`  - Transcript: \`${r.tPath.split('/evals/console-assistant/')[1] ?? r.tPath}\``);
  }
  L.push('');
}

const md = L.join('\n');
if (outPath) { writeFileSync(outPath, md); console.log(`wrote ${outPath}`); } else console.log(md);

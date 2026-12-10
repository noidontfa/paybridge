// Reads one Eval Run's transcripts and shows where the time goes.
// Usage: node .scratch/learn-assistant/code/stability/latency-by-calls.mjs evals/console-assistant/runs/transcripts/<run>
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const runs = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')).result);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const p95 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.ceil(0.95 * s.length) - 1]; };
const sec = (ms) => (ms / 1000).toFixed(1);

console.log(`${runs.length} turns · p50 ${sec(median(runs.map((r) => r.latencyMs)))} s · p95 ${sec(p95(runs.map((r) => r.latencyMs)))} s`);
console.log('\nmodel calls | turns | median latency | min – max');
for (const n of [...new Set(runs.map((r) => r.modelCalls))].sort()) {
  const xs = runs.filter((r) => r.modelCalls === n).map((r) => r.latencyMs);
  console.log(`${String(n).padStart(11)} | ${String(xs.length).padStart(5)} | ${sec(median(xs)).padStart(12)} s | ${sec(Math.min(...xs))} – ${sec(Math.max(...xs))} s`);
}
const toolMs = runs.map((r) => r.toolCalls.reduce((n, t) => n + t.ms, 0));
const toolCalls = runs.flatMap((r) => r.toolCalls);
console.log(`\nper model call (median): ${sec(median(runs.map((r) => r.latencyMs / r.modelCalls)))} s`);
console.log(`tool time per turn: max ${Math.max(...toolMs)} ms`);
console.log(`tool errors: ${toolCalls.filter((t) => t.isError).length} of ${toolCalls.length}`);
const endings = {};
for (const r of runs) endings[r.ending] = (endings[r.ending] ?? 0) + 1;
console.log('endings:', endings);

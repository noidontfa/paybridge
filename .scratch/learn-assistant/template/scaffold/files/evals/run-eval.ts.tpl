import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { sideOf } from '../lib/02-dataset/split.ts';
import { renderReport, type Labels } from '../lib/03-eval/report.ts';
import { runEval, type Agent } from '../lib/03-eval/runner.ts';
import { scorecard, type Scorecard } from '../lib/03-eval/scorecard.ts';
import { createModel } from '../lib/04-agent/loop.ts';
import { codeHash, loadVersion } from '../lib/04-agent/version.ts';
import { agentFor } from '../agent/agent.ts';
import { loadAllCases } from './config.ts';
import { GATES, GRADE } from './eval-config.ts';
import { oracle } from './oracle.ts';

/**
 * One Eval Run of __NAME__.
 *   node evals/run-eval.ts --agent oracle|ai [--version __PREFIX__-1] [--split dev|heldout|all] [--runs 3] [--labels evals/labels/x.yaml] [--baseline evals/runs/<id>.json]
 */
const { values } = parseArgs({ options: {
  agent: { type: 'string', default: 'oracle' }, split: { type: 'string', default: 'dev' }, runs: { type: 'string', default: '3' },
  labels: { type: 'string' }, baseline: { type: 'string' }, version: { type: 'string', default: 'none' },
} });

function realAgent(): Agent {
  if (!process.env.OPENAI_API_KEY) throw new Error('--agent ai needs OPENAI_API_KEY (it calls OpenAI and costs money)');
  if (values.version === 'none') throw new Error('--agent ai needs --version, e.g. --version __PREFIX__-1');
  const dir = join(import.meta.dirname, '../agent');
  const v = loadVersion(join(dir, 'versions'), values.version!);
  const now = codeHash(join(import.meta.dirname, '../lib/04-agent'), dir);
  if (now !== v.code.hash) throw new Error(`${v.id} pins ${v.code.hash} but the code is ${now}: make a new version (or node agent/pin.ts if it never ran)`);
  const model = createModel(v);
  return agentFor(v, () => model);
}
const AGENTS: Record<string, () => Agent> = { oracle: () => oracle, ai: realAgent };
if (!AGENTS[values.agent!]) throw new Error(`unknown agent ${values.agent}; known: ${Object.keys(AGENTS).join(', ')}`);
const agent = AGENTS[values.agent!]!();

const all = loadAllCases();
const cases = values.split === 'all' ? all : all.filter((c) => sideOf(c) === values.split);
const runs = Number(values.runs);
const results = await runEval(cases, agent, GRADE, { runs });
const s = scorecard(results, GATES);

const dir = join(import.meta.dirname, 'runs');
mkdirSync(dir, { recursive: true });
const manifest = parse(readFileSync(join(import.meta.dirname, 'manifest.yaml'), 'utf8')) as { dataset: string };
const runId = `${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${values.agent}-${values.split}`;
const meta = { runId, version: values.version!, dataset: manifest.dataset, split: values.split!, runsPerCase: runs, agent: values.agent! };
const labels = values.labels ? (parse(readFileSync(values.labels, 'utf8')) as Labels) : null;
const baseline = values.baseline && existsSync(values.baseline) ? (JSON.parse(readFileSync(values.baseline, 'utf8')).scorecard as Scorecard) : undefined;
writeFileSync(join(dir, `${runId}.json`), JSON.stringify({ meta, scorecard: s, results }, null, 1));
writeFileSync(join(dir, `${runId}.md`), renderReport(meta, s, results, labels, baseline));
console.log(`${runId}: mean pass rate ${(s.overall * 100).toFixed(1)}%, safety ${s.safety.length}, gates ${s.gates.map((g) => (g.ok === null ? '–' : g.ok ? 'pass' : 'FAIL')).join('/')}`);

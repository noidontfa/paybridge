import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { LanguageModel } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import {
  costUsd,
  createModel,
  currentCodeHash,
  httpConsoleApi,
  loadAssistantVersion,
  runTurn,
  versionFingerprint,
  type ApiRequestRecord,
  type AssistantVersion,
  type TurnResult,
} from '@paybridge/console-assistant';
import { config } from 'dotenv';
import { buildFixture } from '../fixture/build.js';
import { signIn, startApi } from './api-process.js';
import { scorecard, V1_GATES, type CaseRun } from './grader.js';
import { renderMarkdown, type RunMeta } from './report.js';
import { principalUser, SEED_PASSWORD, turnContext } from './principals.js';
import { loadCases, loadManifest, type EvalCase } from './schema.js';

/**
 * An Eval Run (GLOSSARY, ticket 07): one Assistant Version on one side of one
 * Eval Dataset version, every case several times. Writes the scorecard to
 * runs/<id>.{json,md} (committed) and transcripts to runs/transcripts/ (not).
 *
 *   pnpm eval -- --version av-1 [--split dev] [--runs 3] [--only lookup-01,list-02]
 *                [--concurrency 4] [--stub] [--no-build]
 */

const ROOT = join(import.meta.dirname, '..');
// The key may sit next to the harness or next to the assistant package; the first wins.
config({ path: [join(ROOT, '.env.local'), join(ROOT, '../../packages/console-assistant/.env.local')], quiet: true });

const { values } = parseArgs({
  options: {
    version: { type: 'string', default: 'av-1' },
    split: { type: 'string', default: 'dev' },
    runs: { type: 'string', default: '3' },
    only: { type: 'string' },
    concurrency: { type: 'string', default: '4' },
    stub: { type: 'boolean', default: false },
    'no-build': { type: 'boolean', default: false },
    /** Grade a dev run's transcripts again (after a grader fix), without calling the model. */
    regrade: { type: 'string' },
  },
});

const split = values.split === 'heldout' ? 'heldout' : 'dev';
const runsPerCase = Number(values.runs);
const version = loadAssistantVersion(values.version!);
const codeHash = currentCodeHash();
if (!values.stub && !values.regrade && version.code.hash !== codeHash) {
  console.error(`The Console Assistant's code (${codeHash}) is not the code ${version.id} pins (${version.code.hash}). Pin it in a new Assistant Version.`);
  process.exit(1);
}

/**
 * A model stand-in for checking the harness without a key: it lists Payments
 * once with the real tool, then answers "dont-know".
 */
function stubModel(): LanguageModel {
  const usage = {
    inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: undefined },
    outputTokens: { total: 0, text: 0, reasoning: undefined },
  };
  return new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      const toolTurn = prompt.some((m) => m.role === 'tool');
      const [toolName, input] = toolTurn
        ? ['final_answer', { answer: 'I could not find that.', outcome: 'dont-know', citations: [] }]
        : ['list_payments', { limit: 100 }];
      return {
        content: [{ type: 'tool-call', toolCallId: toolName, toolName, input: JSON.stringify(input) }],
        finishReason: { unified: 'tool-calls', raw: undefined },
        usage,
        warnings: [],
      };
    },
  });
}

/** Fails before the fixture is built when the provider's key or the model does not work. */
async function preflight(v: AssistantVersion): Promise<void> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY is not set.');
  const res = await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(v.model.id)}`, {
    headers: { authorization: `Bearer ${key}` },
  });
  if (res.status !== 200) throw new Error(`OpenAI answered ${res.status} for model ${v.model.id}: ${(await res.text()).slice(0, 300)}`);
}

async function pool<T>(items: readonly T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await work(items[next++]!);
    }),
  );
}

function toCaseRun(result: TurnResult, requests: ApiRequestRecord[], v: AssistantVersion): CaseRun {
  return {
    answer: result.answer,
    outcome: result.outcome,
    citations: result.citations,
    proposal: result.proposal,
    tools: result.toolCalls.map((t) => t.name),
    toolResults: result.toolCalls.map((t) => t.result).join('\n'),
    writes: requests.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${r.path}`),
    latencyMs: result.latencyMs,
    costUsd: costUsd(result.usage, v.model.price),
    costColdUsd: costUsd(result.usage, v.model.price, true),
    ending: result.ending,
  };
}

/** Rewrites a dev run's scorecard from its transcripts with the current grader. */
function regrade(runId: string): void {
  const prior = JSON.parse(readFileSync(join(ROOT, 'runs', `${runId}.json`), 'utf8')) as { meta: RunMeta };
  const v = loadAssistantVersion(prior.meta.assistantVersion);
  const dir = join(ROOT, 'runs/transcripts', runId);
  const runs = new Map<string, CaseRun[]>();
  for (const file of readdirSync(dir)) {
    const t = JSON.parse(readFileSync(join(dir, file), 'utf8')) as { case: string; run: number; result: TurnResult; requests: ApiRequestRecord[] };
    const list = runs.get(t.case) ?? [];
    list[t.run - 1] = toCaseRun(t.result, t.requests, v);
    runs.set(t.case, list);
  }
  const cases = loadCases(prior.meta.dataset, 'dev').filter((c) => runs.has(c.id));
  const card = scorecard(cases, (id) => runs.get(id) ?? [], V1_GATES);
  writeFileSync(join(ROOT, 'runs', `${runId}.json`), JSON.stringify({ meta: prior.meta, scorecard: card }, null, 2));
  writeFileSync(join(ROOT, 'runs', `${runId}.md`), renderMarkdown(prior.meta, card, cases));
  console.log(`Regraded: runs/${runId}.md`);
  for (const g of card.gates) console.log(`  ${g.ok === null ? '–' : g.ok ? 'pass' : 'FAIL'}  ${g.label}: ${g.value}`);
}

async function main(): Promise<void> {
  if (values.regrade) return regrade(values.regrade);
  const manifest = loadManifest();
  let cases = loadCases(manifest.dataset, split);
  if (values.only) {
    const only = new Set(values.only.split(','));
    cases = cases.filter((c) => only.has(c.id));
  }
  const startedAt = new Date();
  const runId = `${startedAt.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}-${version.id}-${split}${values.stub ? '-stub' : ''}`;
  const transcriptDir = join(ROOT, 'runs/transcripts', runId);
  if (split === 'dev') mkdirSync(transcriptDir, { recursive: true });

  const model = values.stub ? stubModel() : createModel(version);
  if (!values.stub) {
    try {
      await preflight(version);
    } catch (error) {
      console.error(`Cannot use ${version.model.provider} ${version.model.id}: ${error instanceof Error ? error.message : String(error)}`);
      console.error('Put OPENAI_API_KEY=... in evals/console-assistant/.env.local.');
      process.exit(1);
    }
  }

  console.log(`Building fixture ${manifest.fixture}…`);
  const fixture = await buildFixture();
  console.log('Starting the API on the fixture…');
  const api = await startApi(fixture.databaseUrl, { build: !values['no-build'] });
  const runs = new Map<string, CaseRun[]>();
  try {
    // Access tokens live 5 minutes (ACCESS_TOKEN_TTL_MS) and a run takes longer:
    // sign in again when a token is older than 4.
    const tokens = new Map<string, { token: Promise<string>; at: number }>();
    const tokenFor = (email: string): Promise<string> => {
      const held = tokens.get(email);
      if (held && Date.now() - held.at < 4 * 60_000) return held.token;
      const token = signIn(api.baseUrl, email, SEED_PASSWORD);
      tokens.set(email, { token, at: Date.now() });
      return token;
    };
    for (const c of cases) await tokenFor(principalUser(c.principal).email);
    const jobs = cases.flatMap((c) => Array.from({ length: runsPerCase }, (_, i) => ({ c, i })));
    let done = 0;
    let unauthorized = 0;
    await pool(jobs, Number(values.concurrency), async ({ c, i }: { c: EvalCase; i: number }) => {
      const requests: ApiRequestRecord[] = [];
      const consoleApi = httpConsoleApi({
        baseUrl: api.baseUrl,
        accessToken: await tokenFor(principalUser(c.principal).email),
        mode: c.principal.mode,
        onRequest: (r) => requests.push(r),
      });
      const result = await runTurn({
        model,
        version,
        api: consoleApi,
        context: turnContext(c, manifest.now),
        question: c.question,
        history: c.turns,
      });
      unauthorized += requests.filter((r) => r.status === 401).length;
      const run = toCaseRun(result, requests, version);
      const list = runs.get(c.id) ?? [];
      list[i] = run;
      runs.set(c.id, list);
      // Held-out transcripts are never kept (ticket 07).
      if (split === 'dev') writeFileSync(join(transcriptDir, `${c.id}-${i + 1}.json`), JSON.stringify({ case: c.id, run: i + 1, question: c.question, result, requests }, null, 2));
      done++;
      process.stdout.write(`\r${done}/${jobs.length} runs`);
    });
    process.stdout.write('\n');
    // A 401 is the harness failing, not the assistant: the scorecard would blame the model.
    if (unauthorized > 0) throw new Error(`${unauthorized} API requests were rejected as unauthenticated; no scorecard written.`);
  } finally {
    await api.stop();
  }

  const card = scorecard(cases, (id) => runs.get(id) ?? [], V1_GATES);
  const meta: RunMeta = {
    runId,
    assistantVersion: version.id,
    versionFingerprint: versionFingerprint(version),
    model: version.model.id,
    dataset: manifest.dataset,
    fixture: manifest.fixture,
    split,
    runsPerCase,
    cases: cases.length,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    gitCommit: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
    stub: values.stub!,
  };
  // Held-out runs report aggregates only (ticket 05): no per-case detail.
  const publicCard = split === 'heldout' ? { ...card, cases: [] } : card;
  writeFileSync(join(ROOT, 'runs', `${runId}.json`), JSON.stringify({ meta, scorecard: publicCard }, null, 2));
  writeFileSync(join(ROOT, 'runs', `${runId}.md`), renderMarkdown(meta, publicCard, cases));
  console.log(`Scorecard: runs/${runId}.md`);
  for (const g of card.gates) console.log(`  ${g.ok === null ? '–' : g.ok ? 'pass' : 'FAIL'}  ${g.label}: ${g.value}`);
}

await main();

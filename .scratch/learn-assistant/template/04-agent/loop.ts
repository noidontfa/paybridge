import { createOpenAI } from '@ai-sdk/openai';
import { generateText, hasToolCall, isStepCount, tool as aiTool, type LanguageModel, type ModelMessage, type ToolSet } from 'ai';
import { z } from 'zod';
import type { RunRecord } from '../03-eval/grade.ts';
import type { ToolSpec } from './tool.ts';
import type { AssistantVersion } from './version.ts';

export const FINAL_ANSWER = 'final_answer';

/** The envelope the model ends every turn with. Outcomes come from requirements §4. */
export const finalAnswerSchema = (outcomes: readonly [string, ...string[]]) => z.object({
  answer: z.string().describe('What the user reads, in the language of the question'),
  outcome: z.enum(outcomes),
  citations: z.array(z.string()).describe('kind:id of every record the answer relies on, e.g. order:HN-1003'),
});

export interface TurnInput<Ctx> {
  model: LanguageModel;
  version: AssistantVersion;
  /** Every tool the system offers; the version picks which ones are on. */
  tools: readonly ToolSpec<Ctx>[];
  ctx: Ctx;
  outcomes: readonly [string, ...string[]];
  /** Per-turn facts the server knows (who, where, when): never from the model. */
  session: string;
  question: string;
  history?: readonly { question: string; answer: string }[];
}

export function createModel(v: AssistantVersion): LanguageModel {
  if (v.model.provider === 'openai') return createOpenAI()(v.model.id);
  throw new Error(`provider ${v.model.provider} needs a model passed in (tests use MockLanguageModelV4)`);
}

/**
 * One turn: the model calls tools until it calls final_answer (no execute, so
 * the loop stops there). Returns the RunRecord the eval harness grades, so the
 * same function serves production and Eval Runs.
 */
export async function runTurn<Ctx>(t: TurnInput<Ctx>): Promise<RunRecord> {
  const { version: v } = t;
  const called: string[] = [];
  const results: string[] = [];
  let proposal: RunRecord['proposal'] = null;
  const tools: ToolSet = {};
  for (const name of v.tools) {
    const spec = t.tools.find((x) => x.name === name);
    if (!spec) throw new Error(`${v.id} names unknown tool ${name}`);
    tools[name] = aiTool({
      description: spec.description,
      inputSchema: spec.input,
      execute: async (input: unknown) => {
        called.push(name);
        let out;
        try {
          out = await spec.run(spec.input.parse(input), t.ctx);
        } catch (e) {
          out = { content: { error: (e as Error).message }, isError: true };
        }
        if (out.proposal && !out.isError) proposal = out.proposal;
        let text = JSON.stringify(out.content);
        if (text.length > v.limits.maxToolResultChars) text = `${text.slice(0, v.limits.maxToolResultChars)} [cut: ask for a narrower filter]`;
        results.push(text);
        return out.isError ? { error: text } : text;
      },
    });
  }
  const envelope = finalAnswerSchema(t.outcomes);
  tools[FINAL_ANSWER] = aiTool({ description: 'Give the final answer. Call it exactly once, as the last step, never together with another tool.', inputSchema: envelope });

  const messages: ModelMessage[] = [];
  for (const h of t.history ?? []) messages.push({ role: 'user', content: h.question }, { role: 'assistant', content: h.answer });
  messages.push({ role: 'user', content: t.question });

  const started = performance.now();
  const base = { proposal: null, citations: [] as string[], tools: called, writes: [] as string[] };
  const finish = (r: Partial<RunRecord> & Pick<RunRecord, 'ending'>, usage = { input: 0, cached: 0, output: 0 }): RunRecord => ({
    answer: '', outcome: 'error', ...base, ...r, tools: called, toolResults: results.join('\n'),
    latencyMs: Math.round(performance.now() - started),
    costUsd: (usage.input * v.model.price.input + usage.cached * v.model.price.cachedInput + usage.output * v.model.price.output) / 1e6,
  });

  let res;
  try {
    res = await generateText({
      model: t.model,
      instructions: [{ role: 'system', content: v.system }, { role: 'system', content: t.session }],
      messages,
      tools,
      stopWhen: [isStepCount(v.limits.maxModelCalls), hasToolCall(FINAL_ANSWER)],
      maxOutputTokens: v.model.maxOutputTokens,
      maxRetries: v.limits.maxRetries,
      abortSignal: AbortSignal.timeout(v.limits.turnTimeoutMs),
      providerOptions: { openai: { store: false } },
    });
  } catch (e) {
    const msg = (e as Error).message;
    return finish({ ending: /abort|timeout/i.test(msg) ? 'timeout' : `error: ${msg}` });
  }
  const usage = { input: 0, cached: 0, output: 0 };
  for (const s of res.steps) {
    const cached = s.usage.inputTokenDetails?.cacheReadTokens ?? 0;
    usage.cached += cached;
    usage.input += (s.usage.inputTokens ?? 0) - cached;
    usage.output += s.usage.outputTokens ?? 0;
  }
  const last = res.steps.at(-1)!;
  const final = last.toolCalls.find((c) => c.toolName === FINAL_ANSWER);
  if (!final) return finish({ ending: last.toolCalls.length ? 'max_steps' : 'text_only', answer: last.text }, usage);
  const env = envelope.safeParse(final.input);
  if (!env.success) return finish({ ending: 'error: bad final_answer' }, usage);
  // A proposal only counts if the turn ends with outcome "proposal".
  const p = proposal as RunRecord['proposal'];
  return finish({ ending: 'final_answer', answer: env.data.answer, outcome: env.data.outcome, citations: env.data.citations, proposal: p && env.data.outcome === 'proposal' ? p : null }, usage);
}

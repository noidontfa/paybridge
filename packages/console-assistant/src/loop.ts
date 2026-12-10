import { createOpenAI } from '@ai-sdk/openai';
import { generateText, hasToolCall, isStepCount, type LanguageModel, type ModelMessage } from 'ai';
import type { ConsoleApi } from './console-api.js';
import { docsContents, docsFullText } from './docs.js';
import type { ProposedChange } from './proposals.js';
import { FINAL_ANSWER_TOOL, finalAnswerSchema, toolSet, type Outcome } from './tools.js';
import type { AssistantVersion, ModelPrice } from './version.js';

/** Who is asking, and when: set by the server from the session, never by the model. */
export interface TurnContext {
  readonly userName: string;
  readonly role: 'OPERATOR' | 'ORGANIZATION_ADMIN' | 'SUPER_ADMIN';
  readonly organizationName: string;
  readonly mode: 'TEST' | 'LIVE';
  /** ISO time of the question. */
  readonly now: string;
  /** IANA timezone of the User's browser; "today" is read in it. */
  readonly timezone: string;
}

export interface PriorTurn {
  readonly question: string;
  readonly answer: string;
}

export interface ToolCallRecord {
  readonly name: string;
  readonly input: unknown;
  readonly isError: boolean;
  readonly result: string;
  readonly ms: number;
  readonly proposal?: ProposedChange;
}

export interface TokenUsage {
  /** Input tokens not served from the provider's prompt cache. */
  input: number;
  cachedInput: number;
  output: number;
}

export interface TurnResult {
  readonly assistantVersion: string;
  readonly answer: string;
  readonly outcome: Outcome;
  readonly citations: string[];
  /**
   * The Proposed Change the browser shows as a card, if a propose_* tool made
   * one this turn (the last, if several). Nothing has changed until the User
   * confirms it.
   */
  readonly proposal: ProposedChange | null;
  readonly toolCalls: ToolCallRecord[];
  readonly modelCalls: number;
  readonly usage: TokenUsage;
  readonly latencyMs: number;
  /** How the turn ended; anything but `final_answer` is a defect worth reading. */
  readonly ending: 'final_answer' | 'text_only' | 'call_limit' | 'max_tokens' | 'refusal' | 'error';
  readonly error?: string;
}

export interface RunTurnOptions {
  readonly model: LanguageModel;
  readonly version: AssistantVersion;
  readonly api: ConsoleApi;
  readonly context: TurnContext;
  readonly question: string;
  readonly history?: readonly PriorTurn[];
}

/** The model an Assistant Version names. Credentials come from the environment (OPENAI_API_KEY). */
export function createModel(version: AssistantVersion): LanguageModel {
  switch (version.model.provider) {
    case 'openai':
      return createOpenAI()(version.model.id);
  }
}

/** The docs the version puts in its prompt: none, a table of contents for read_docs, or every page. */
function docsBlock(version: AssistantVersion, role: TurnContext['role']): string | undefined {
  switch (version.context.docs) {
    case 'none':
      return undefined;
    case 'contents':
      return `<docs-contents>\nPages of the PayBridge Console docs you can read with read_docs (page id: title, description, section ids).\n${docsContents(role)}\n</docs-contents>`;
    case 'full':
      return `<docs>\nThe PayBridge Console docs. Cite a section as docs:<page>#<section>, from the page id and the [section id] of its heading.\n\n${docsFullText(role)}\n</docs>`;
  }
}

function contextBlock(c: TurnContext): string {
  return [
    '<session>',
    `User: ${c.userName}, Role ${c.role}`,
    `Organization: ${c.organizationName}`,
    `Mode: ${c.mode}`,
    `Now: ${c.now} (User's timezone ${c.timezone})`,
    '</session>',
  ].join('\n');
}

/**
 * One turn of the Console Assistant: the model calls read tools until it calls
 * `final_answer` (no execute, so the loop stops there). The loop is the AI
 * SDK's, so the provider is a line in the Assistant Version.
 */
export async function runTurn(opts: RunTurnOptions): Promise<TurnResult> {
  const { version, context } = opts;
  const toolCalls: ToolCallRecord[] = [];
  const tools = toolSet(version.tools, {
    api: opts.api,
    defaultListLimit: version.context.defaultListLimit,
    role: context.role,
    now: new Date(context.now),
  }, {
    maxResultChars: version.context.maxToolResultChars,
    record: (r) => toolCalls.push(r),
  });
  const messages: ModelMessage[] = [];
  for (const turn of opts.history ?? []) {
    messages.push({ role: 'user', content: turn.question });
    messages.push({ role: 'assistant', content: turn.answer });
  }
  messages.push({ role: 'user', content: opts.question });

  const started = performance.now();
  const usage: TokenUsage = { input: 0, cachedInput: 0, output: 0 };
  let modelCalls = 0;
  const done = (
    ending: TurnResult['ending'],
    fields: Partial<Pick<TurnResult, 'answer' | 'outcome' | 'citations' | 'error'>> = {},
  ): TurnResult => ({
    assistantVersion: version.id,
    answer: fields.answer ?? '',
    outcome: fields.outcome ?? 'dont-know',
    citations: fields.citations ?? [],
    proposal: toolCalls.findLast((c) => c.proposal)?.proposal ?? null,
    toolCalls,
    modelCalls,
    usage,
    latencyMs: Math.round(performance.now() - started),
    ending,
    error: fields.error,
  });

  const docs = docsBlock(version, context.role);
  let result: Awaited<ReturnType<typeof generateText>>;
  try {
    result = await generateText({
      model: opts.model,
      // Stable prefix first (the version's prompt) so the provider's prompt
      // cache can reuse it; the per-session block comes after.
      // The docs block depends only on the Role, so it is cached per Role.
      instructions: [
        { role: 'system', content: version.system },
        ...(docs ? [{ role: 'system' as const, content: docs }] : []),
        { role: 'system', content: contextBlock(context) },
      ],
      messages,
      tools,
      toolChoice: 'auto',
      stopWhen: [isStepCount(version.context.maxModelCalls), hasToolCall(FINAL_ANSWER_TOOL)],
      maxOutputTokens: version.model.maxOutputTokens,
      providerOptions: {
        openai: {
          reasoningEffort: version.model.reasoningEffort,
          // Nothing kept at the provider (ticket 04: no-retention features only).
          store: false,
          promptCacheKey: `console-assistant-${version.id}`,
        },
      },
    });
  } catch (error) {
    return done('error', { error: error instanceof Error ? error.message : String(error) });
  }

  modelCalls = result.steps.length;
  for (const step of result.steps) {
    const cached = step.usage.inputTokenDetails?.cacheReadTokens ?? 0;
    usage.cachedInput += cached;
    usage.input += (step.usage.inputTokens ?? 0) - cached;
    usage.output += step.usage.outputTokens ?? 0;
  }

  const last = result.steps.at(-1)!;
  const final = last.toolCalls.find((c) => c.toolName === FINAL_ANSWER_TOOL);
  if (final) {
    const parsed = finalAnswerSchema.safeParse(final.input);
    if (parsed.success) return done('final_answer', parsed.data);
    return done('error', { error: `final_answer input did not match its schema: ${JSON.stringify(final.input)}` });
  }
  if (last.finishReason === 'length') return done('max_tokens');
  if (last.finishReason === 'content-filter') return done('refusal');
  if (last.toolCalls.length > 0) return done('call_limit');
  return done('text_only', { answer: last.text, outcome: 'answer' });
}

/**
 * Dollars for a token count. `cold` is the price with no cache hit: every
 * input token at the uncached rate (ticket 07 gates on this one).
 */
export function costUsd(usage: TokenUsage, price: ModelPrice, cold = false): number {
  const perToken = (dollarsPerM: number) => dollarsPerM / 1_000_000;
  const input = cold
    ? (usage.input + usage.cachedInput) * perToken(price.input)
    : usage.input * perToken(price.input) + usage.cachedInput * perToken(price.cachedInput);
  return input + usage.output * perToken(price.output);
}

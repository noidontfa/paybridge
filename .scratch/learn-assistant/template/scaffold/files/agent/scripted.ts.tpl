import { MockLanguageModelV4 } from 'ai/test';

type Part = { type: 'tool-call'; toolCallId: string; toolName: string; input: string } | { type: 'text'; text: string };
export const call = (toolName: string, input: object): Part => ({ type: 'tool-call', toolCallId: `${toolName}-${Math.random().toString(36).slice(2, 8)}`, toolName, input: JSON.stringify(input) });

/**
 * A model that plays back one scripted response per call and keeps every
 * prompt. Free and deterministic: it tests tools, loop and grader together,
 * not the model's judgment (that needs a real Eval Run).
 */
export function scripted(responses: Part[][]) {
  const prompts: unknown[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      prompts.push(structuredClone(options.prompt));
      const content = responses.shift();
      if (!content) throw new Error('no more scripted responses');
      return {
        content,
        finishReason: { unified: content.some((p) => p.type === 'tool-call') ? 'tool-calls' : 'stop', raw: undefined },
        usage: { inputTokens: { total: 1000, noCache: 1000, cacheRead: 0, cacheWrite: undefined }, outputTokens: { total: 100, text: 100, reasoning: undefined } },
        warnings: [],
      };
    },
  });
  return { model, prompts };
}

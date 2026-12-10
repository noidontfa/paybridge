import { MockLanguageModelV4 } from 'ai/test';
import type { ConsoleApi } from './console-api.js';
import { costUsd, runTurn, type TurnContext } from './loop.js';
import { loadAssistantVersion } from './version.js';

const version = loadAssistantVersion('av-1');
const context: TurnContext = {
  userName: 'Olu',
  role: 'OPERATOR',
  organizationName: 'Default Organization',
  mode: 'TEST',
  now: '2026-06-15T03:00:00.000Z',
  timezone: 'Asia/Ho_Chi_Minh',
};

type Part = { type: 'tool-call'; toolCallId: string; toolName: string; input: string } | { type: 'text'; text: string };
const call = (toolName: string, input: object, id = toolName): Part => ({ type: 'tool-call', toolCallId: id, toolName, input: JSON.stringify(input) });

/** A model that plays back one scripted response per call and keeps every prompt. */
function scripted(responses: Part[][]) {
  const prompts: unknown[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      prompts.push(structuredClone(options.prompt));
      const content = responses.shift();
      if (!content) throw new Error('no more scripted responses');
      return {
        content,
        finishReason: { unified: content.some((p) => p.type === 'tool-call') ? 'tool-calls' : 'stop', raw: undefined },
        usage: {
          inputTokens: { total: 100, noCache: 60, cacheRead: 40, cacheWrite: undefined },
          outputTokens: { total: 20, text: 20, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, prompts };
}

function fakeApi(): ConsoleApi & { paths: string[] } {
  const paths: string[] = [];
  return {
    paths,
    async get(path, query) {
      paths.push(`${path}?${new URLSearchParams(query as Record<string, string>)}`);
      if (path === '/internal/payments') {
        return { status: 200, body: { items: [{ id: 'p1', upstreamReference: 'SEED-P11', status: 'PENDING', nextAction: { token: 'secret' } }], nextCursor: null } };
      }
      return { status: 404, body: { message: 'nope' } };
    },
  };
}

describe('runTurn', () => {
  it('runs read tools until final_answer and returns its envelope', async () => {
    const { model, prompts } = scripted([
      [call('list_payments', { q: 'P11' })],
      [call('final_answer', { answer: 'P11 is PENDING', outcome: 'answer', citations: ['payment:p1'] })],
    ]);
    const api = fakeApi();
    const result = await runTurn({ model, version, api, context, question: 'What about P11?' });

    expect(result).toMatchObject({ ending: 'final_answer', outcome: 'answer', citations: ['payment:p1'], modelCalls: 2 });
    expect(api.paths).toEqual(['/internal/payments?limit=20&q=P11']);
    expect(result.toolCalls[0]!.result).not.toContain('secret');
    expect(result.usage).toEqual({ input: 120, cachedInput: 80, output: 40 });
    // The tool result went back to the model, and the session block came after the version's prompt.
    expect(JSON.stringify(prompts[1])).toContain('SEED-P11');
    const first = JSON.stringify(prompts[0]);
    expect(first.indexOf('You are the Console Assistant')).toBeLessThan(first.indexOf('Mode: TEST'));
  });

  it('turns a 404 into an error result instead of throwing', async () => {
    const { model } = scripted([
      [call('get_payment', { id: '7f1c0e1e-1f5c-4c86-9b0b-6a8f4f1d2c3b' })],
      [call('final_answer', { answer: 'Not found', outcome: 'dont-know', citations: [] })],
    ]);
    const result = await runTurn({ model, version, api: fakeApi(), context, question: 'Payment 7f1c…?' });
    expect(result.toolCalls[0]).toMatchObject({ name: 'get_payment', isError: true });
    expect(result.outcome).toBe('dont-know');
  });

  it('ends as text_only when the model answers without final_answer', async () => {
    const { model } = scripted([[{ type: 'text', text: 'Sorry.' }]]);
    const result = await runTurn({ model, version, api: fakeApi(), context, question: '?' });
    expect(result.error).toBeUndefined();
    expect(result).toMatchObject({ ending: 'text_only', answer: 'Sorry.' });
  });

  it('stops at the call limit', async () => {
    const { model } = scripted(Array.from({ length: 20 }, (_, i) => [call('list_reviews', {}, `c${i}`)]));
    const result = await runTurn({ model, version, api: fakeApi(), context, question: '?' });
    expect(result).toMatchObject({ ending: 'call_limit', modelCalls: version.context.maxModelCalls });
  });
});

describe('runTurn with docs and Proposed Changes', () => {
  const v12 = {
    ...version,
    tools: [...version.tools, 'read_docs', 'propose_resend_webhook_delivery'],
    context: { ...version.context, docs: 'contents' as const },
  };
  const delivery = (status: string): ConsoleApi => ({
    async get(path) {
      if (path.startsWith('/internal/webhook-deliveries/')) {
        return { status: 200, body: { id: 'd1', paymentId: 'p1', eventKind: 'payment.succeeded', status, attempts: 3, lastHttpStatus: 500, lastAttemptAt: '2026-06-15T01:00:00.000Z' } };
      }
      return { status: 404, body: {} };
    },
  });
  const uuid = '7f1c0e1e-1f5c-4c86-9b0b-6a8f4f1d2c3b';

  it('puts the docs contents, for the Role, between the prompt and the session block', async () => {
    const { model, prompts } = scripted([
      [call('read_docs', { page: 'reference/exceptions', section: 'how-a-review-closes' })],
      [call('final_answer', { answer: 'After 72 hours', outcome: 'answer', citations: ['docs:reference/exceptions#how-a-review-closes'] })],
    ]);
    const result = await runTurn({ model, version: v12, api: fakeApi(), context, question: 'When?' });
    const first = JSON.stringify(prompts[0]);
    expect(first.indexOf('<docs-contents>')).toBeGreaterThan(first.indexOf('You are the Console Assistant'));
    expect(first.indexOf('<docs-contents>')).toBeLessThan(first.indexOf('Mode: TEST'));
    expect(first).not.toContain('- platform:');
    expect(result.toolCalls[0]).toMatchObject({ name: 'read_docs', isError: false });
    expect(result.toolCalls[0]!.result).toContain('72 hours');
    expect(result.proposal).toBeNull();
  });

  it('returns the Proposed Change a propose tool made, and writes nothing', async () => {
    const { model } = scripted([
      [call('propose_resend_webhook_delivery', { deliveryId: uuid })],
      [call('final_answer', { answer: 'Confirm on the card.', outcome: 'answer', citations: ['webhook_delivery:d1'] })],
    ]);
    const result = await runTurn({ model, version: v12, api: delivery('FAILED'), context, question: 'Resend it' });
    expect(result.proposal).toMatchObject({ kind: 'resend_webhook_delivery', target: 'webhook_delivery:d1' });
  });

  it('proposes nothing for a delivery that already succeeded', async () => {
    const { model } = scripted([
      [call('propose_resend_webhook_delivery', { deliveryId: uuid })],
      [call('final_answer', { answer: 'Already delivered.', outcome: 'answer', citations: ['webhook_delivery:d1'] })],
    ]);
    const result = await runTurn({ model, version: v12, api: delivery('SUCCEEDED'), context, question: 'Resend it' });
    expect(result.proposal).toBeNull();
    expect(result.toolCalls[0]).toMatchObject({ isError: true });
  });
});

describe('cost', () => {
  it('prices cold cache as if no input token were cached', () => {
    const u = { input: 1_000_000, cachedInput: 1_000_000, output: 1_000_000 };
    expect(costUsd(u, version.model.price)).toBeCloseTo(0.1 + 0.01 + 0.5);
    expect(costUsd(u, version.model.price, true)).toBeCloseTo(0.1 + 0.1 + 0.5);
  });
});

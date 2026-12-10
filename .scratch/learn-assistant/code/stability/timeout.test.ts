import { MockLanguageModelV4 } from 'ai/test';
import { runTurn } from './loop.js';
import { loadAssistantVersion } from './version.js';

const base = loadAssistantVersion('av-1');
const version = { ...base, context: { ...base.context, turnTimeoutMs: 300, stepTimeoutMs: 200, maxRetries: 0 } };

it('ends a turn whose model call hangs as error, within the step timeout', async () => {
  const model = new MockLanguageModelV4({
    doGenerate: (options) =>
      new Promise((_, reject) => {
        options.abortSignal?.addEventListener('abort', () => reject(options.abortSignal!.reason));
      }),
  });
  const result = await runTurn({
    model,
    version,
    api: { get: async () => ({ status: 200, body: {} }) },
    context: { userName: 'Olu', role: 'OPERATOR', organizationName: 'Default', mode: 'TEST', now: '2026-06-15T03:00:00.000Z', timezone: 'Asia/Ho_Chi_Minh' },
    question: '?',
  });
  expect(result.ending).toBe('error');
  expect(result.error).toMatch(/timeout/i);
  expect(result.latencyMs).toBeLessThan(1000);
});

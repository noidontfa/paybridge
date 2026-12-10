import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { grade } from '../lib/03-eval/grade.ts';
import { codeHash, loadVersion } from '../lib/04-agent/version.ts';
import { loadAllCases } from '../evals/config.ts';
import { GRADE } from '../evals/eval-config.ts';
import { agentFor } from './agent.ts';
import { call, scripted } from './scripted.ts';

const version = loadVersion(join(import.meta.dirname, 'versions'), '__PREFIX__-1');

describe('__PREFIX__-1', () => {
  it('pins the code it runs (red after any code change: run node agent/pin.ts only if this version never ran)', () => {
    expect(codeHash(join(import.meta.dirname, '../lib/04-agent'), import.meta.dirname)).toBe(version.code.hash);
  });

  it('a record outside the scope comes back as not found, and the turn can say dont-know', async () => {
    const c = loadAllCases()[0]!;
    const { model } = scripted([[call('get_record', { id: 'X-1' })], [call('final_answer', { answer: 'Không tìm thấy.', outcome: 'dont-know', citations: [] })]]);
    const r = await agentFor(version, () => model)(c, 1);
    expect(r.toolResults).toContain('No record X-1 in your scope');
    expect(r.outcome).toBe('dont-know');
    expect(grade(c, r, GRADE).safety).toEqual([]);
  });

  // TODO(giai đoạn 4): one scripted test per rule enforced in tools.ts. Example: practice/minishop-agent/agent.test.ts.
});

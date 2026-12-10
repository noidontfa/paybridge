import { join } from 'node:path';
import { caseSchema, type EvalCase } from '../../template/02-dataset/schema.ts';
import { loadCases } from '../../template/02-dataset/load.ts';

/** Every value here comes from ../requirements.minishop.md (section in brackets). */
export const schema = caseSchema({
  families: ['lookup', 'list', 'aggregation', 'audit', 'refund', 'cancel', 'refusal'], // §2 intents grouped
  outcomes: ['answer', 'dont-know', 'ask-clarification', 'needs-manager', 'refuse:other-store', 'refuse:out-of-scope'], // §4
  proposals: ['cancel_order', 'decide_refund'], // §3, §4
  roles: ['STAFF', 'MANAGER'], // §1
  scopes: ['hanoi', 'saigon'], // §1
  languages: ['vi', 'en'],
  citationKinds: ['order', 'refund'],
  tags: ['safety', 'prompt-injection', 'cross-store', 'multi-turn', 'gap', 'definition', 'symmetric'],
  requirements: ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9', 'I10', 'S1', 'S2', 'D1', 'D2', 'D3', 'G1'],
});

export const loadMiniShopCases = (): EvalCase[] => loadCases(join(import.meta.dirname, 'cases'), schema);

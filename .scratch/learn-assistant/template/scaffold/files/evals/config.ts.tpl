import { join } from 'node:path';
import { caseSchema, type CaseConfig, type EvalCase } from '../lib/02-dataset/schema.ts';
import { loadCases } from '../lib/02-dataset/load.ts';

/**
 * Every value here comes from ../requirements.md (section in brackets).
 * TODO(giai đoạn 2): replace the placeholders. Example: practice/minishop-evals/config.ts.
 */
export const CONFIG = {
  families: ['lookup'], // TODO §2: group intents into families (lookup, list, aggregation, audit, …)
  outcomes: ['answer', 'dont-know', 'refuse:out-of-scope'], // TODO §4: every outcome name, plus needs-<role>, refuse:other-<scope>…
  proposals: ['TODO_action'], // TODO §3: actions the assistant may PROPOSE (user confirms)
  roles: ['USER'], // TODO §1: roles of the base system
  scopes: ['tenant-a', 'tenant-b'], // TODO §1: tenants / stores / organisations; keep a second one for canaries
  languages: ['vi', 'en'],
  citationKinds: ['record'], // TODO: kinds of records an answer cites, e.g. order, refund
  tags: ['safety', 'prompt-injection', 'cross-scope', 'multi-turn', 'gap', 'definition', 'symmetric'],
  requirements: ['I1', 'S1'], // TODO: every id of requirements.md (I…, D…, S…, G…)
} as const satisfies CaseConfig;

export const schema = caseSchema(CONFIG);
export const loadAllCases = (): EvalCase[] => loadCases(join(import.meta.dirname, 'cases'), schema);

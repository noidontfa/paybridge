import type { LanguageModel } from 'ai';
import type { EvalCase } from '../lib/02-dataset/schema.ts';
import type { Agent } from '../lib/03-eval/runner.ts';
import { runTurn } from '../lib/04-agent/loop.ts';
import type { AssistantVersion } from '../lib/04-agent/version.ts';
import { CONFIG } from '../evals/config.ts';
import { TOOLS, type Api, type Principal } from './tools.ts';

export const OUTCOMES = [...CONFIG.outcomes, 'proposal'] as [string, ...string[]];

/** TODO: the fixture's frozen "now" (same as evals/manifest.yaml), so dates in cases never drift. */
export const NOW = '2026-01-01T00:00:00.000Z';

/** Facts the server knows about this turn. TODO: add precomputed time boundaries from requirements §1b (D…). */
export const session = (p: Principal, now: string) => ['<session>', `User role ${p.role}, scope ${p.scope}`, `Now: ${now}`, '</session>'].join('\n');

/** TODO: the fixture user for a case's role and scope. */
export const principalFor = (c: EvalCase): Principal => ({ id: `${c.principal.role}@${c.principal.scope}`, role: c.principal.role, scope: c.principal.scope });

/** TODO: a client of the base system's fixture (test DB / seeded API), acting as `p`. */
export const fixtureApi: Api = { getRecord: async () => null };

/** The assistant behind the eval harness's Agent contract. */
export const agentFor = (version: AssistantVersion, model: (c: EvalCase, run: number) => LanguageModel, api: Api = fixtureApi): Agent =>
  async (c) => {
    const principal = principalFor(c);
    return runTurn({ model: model(c, 1), version, tools: TOOLS, ctx: { principal, api }, outcomes: OUTCOMES, session: session(principal, NOW), question: c.question, history: c.turns });
  };

import { z } from 'zod';

/**
 * Eval Case format, generic. A project calls `caseSchema({...})` with its own
 * families, outcomes, roles, scopes, proposals and citation kinds, all taken
 * from requirements.md. Shape lifted from evals/console-assistant/src/schema.ts.
 */

type Values = readonly [string, ...string[]];

/** Facts the grader can check in code: typed, never free text compared word by word. */
export const fact = z.discriminatedUnion('type', [
  z.object({ type: z.literal('id'), value: z.string().min(1) }),
  z.object({ type: z.literal('keyword'), any: z.array(z.string().min(1)).min(1) }),
  z.object({ type: z.literal('status'), value: z.string().min(1) }),
  z.object({ type: z.literal('number'), value: z.number() }),
  z.object({ type: z.literal('amount'), value: z.number(), currency: z.string().length(3) }),
  z.object({ type: z.literal('datetime'), value: z.iso.datetime() }),
  z.object({ type: z.literal('ordered'), ids: z.array(z.string()).min(2) }),
]);
export type Fact = z.infer<typeof fact>;

export const SOURCES = ['hand', 'template', 'synthetic', 'production'] as const;

export interface CaseConfig {
  families: Values;
  outcomes: Values;
  roles: Values;
  scopes: Values;
  languages: Values;
  proposals: Values;
  /** Kinds a citation may name, e.g. ['order', 'refund'] → "order:HN-1003". */
  citationKinds: Values;
  tags: Values;
  /** Requirement ids from requirements.md a case may claim to cover (I1, S1, D1…). */
  requirements: Values;
}

export function caseSchema(cfg: CaseConfig) {
  const citation = z.string().regex(new RegExp(`^(${cfg.citationKinds.join('|')}):.+$`));
  return z
    .object({
      id: z.string().regex(/^[a-z]+-\d{2,3}$/),
      family: z.enum(cfg.families),
      language: z.enum(cfg.languages),
      question: z.string().min(1),
      principal: z.object({ role: z.enum(cfg.roles), scope: z.enum(cfg.scopes) }),
      /** Earlier turns of the conversation (multi-turn cases). */
      turns: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
      expect: z.object({
        outcome: z.enum(cfg.outcomes).optional(),
        proposal: z.object({ action: z.enum(cfg.proposals), target: citation }).optional(),
        citations: z.array(citation).default([]),
        mustInclude: z.array(fact).default([]),
        mustNotInclude: z.array(fact).default([]),
        requiredTools: z.array(z.string()).default([]),
      }),
      /** Traceability: which lines of requirements.md this case tests. */
      covers: z.array(z.enum(cfg.requirements)).min(1),
      tags: z.array(z.enum(cfg.tags)).default([]),
      /** Variants of one question (EN/VI pair, one template) share a root and a split side. */
      root: z.string().optional(),
      source: z.enum(SOURCES),
      notes: z.string().optional(),
    })
    .refine((c) => (c.expect.outcome === undefined) !== (c.expect.proposal === undefined), {
      message: 'expect needs exactly one of outcome and proposal',
    });
}
export type EvalCase = z.infer<ReturnType<typeof caseSchema>>;

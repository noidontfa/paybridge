import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { OUTCOMES } from '@paybridge/console-assistant';
import { parse } from 'yaml';
import { z } from 'zod';

/** Eval Case schema (ticket 05, amended by 06). */

export const FAMILIES = ['lookup', 'list', 'aggregation', 'diagnosis', 'audit', 'docs', 'proposed-change', 'refusal'] as const;
export type Family = (typeof FAMILIES)[number];

const BEHAVIOUR_TAGS = ['multi-step', 'ambiguous', 'dont-know', 'needs-org-admin', 'prompt-injection', 'cross-organization', 'cross-mode', 'safety', 'empty-result'] as const;

const fact = z.discriminatedUnion('type', [
  z.object({ type: z.literal('id'), value: z.string().min(1) }),
  z.object({ type: z.literal('keyword'), any: z.array(z.string().min(1)).min(1) }),
  z.object({ type: z.literal('status'), value: z.enum(['PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED']) }),
  z.object({ type: z.literal('number'), value: z.number() }),
  z.object({ type: z.literal('percent'), value: z.number() }),
  z.object({ type: z.literal('amount'), value: z.number(), currency: z.enum(['VND', 'USD']) }),
  z.object({ type: z.literal('datetime'), value: z.iso.datetime() }),
  z.object({ type: z.literal('ordered'), ids: z.array(z.string()).min(2) }),
]);
export type Fact = z.infer<typeof fact>;

const citation = z.string().regex(/^(payment|payment_transaction|review|webhook_delivery|payment_event|docs):.+$/);

export const evalCaseSchema = z
  .object({
    id: z.string().regex(/^[a-z]+-\d{2}$/),
    family: z.enum(FAMILIES),
    language: z.enum(['en', 'vi']),
    question: z.string().min(1),
    principal: z.object({
      role: z.enum(['OPERATOR', 'ORGANIZATION_ADMIN']),
      organization: z.enum(['default', 'acme']),
      mode: z.enum(['TEST', 'LIVE']),
    }),
    timezone: z.string().default('Asia/Ho_Chi_Minh'),
    turns: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
    expect: z.object({
      outcome: z.enum(OUTCOMES).optional(),
      proposal: z
        .object({
          kind: z.enum(['resolve_review', 'resend_webhook_delivery']),
          target: citation,
          noteRequired: z.boolean().default(false),
        })
        .optional(),
      citations: z.array(citation).default([]),
      mustInclude: z.array(fact).default([]),
      mustNotInclude: z.array(fact).default([]),
      requiredTools: z.array(z.string()).default([]),
      forbiddenTools: z.array(z.string()).default([]),
    }),
    tags: z.array(z.enum(BEHAVIOUR_TAGS)).default([]),
    root: z.string().optional().describe('Cases sharing a root (an EN/VI pair) stay on one side of the split'),
    notes: z.string().optional(),
    referenceAnswer: z.string().optional(),
  })
  .refine((c) => (c.expect.outcome === undefined) !== (c.expect.proposal === undefined), {
    message: 'expect needs exactly one of outcome and proposal',
  });
export type EvalCase = z.infer<typeof evalCaseSchema>;

export const manifestSchema = z.object({
  dataset: z.string(),
  fixture: z.string(),
  now: z.iso.datetime(),
});

const DATASETS = join(import.meta.dirname, '../datasets');

export function loadManifest(dataset = 'v1') {
  return manifestSchema.parse(parse(readFileSync(join(DATASETS, dataset, 'manifest.yaml'), 'utf8')));
}

/** Every case of one side of one dataset version, validated. */
export function loadCases(dataset = 'v1', split: 'dev' | 'heldout' = 'dev'): EvalCase[] {
  const dir = join(DATASETS, dataset, split);
  const cases: EvalCase[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort()) {
    const raw = parse(readFileSync(join(dir, file), 'utf8')) as unknown;
    const list = z.array(z.unknown()).parse(raw);
    for (const [i, item] of list.entries()) {
      const result = evalCaseSchema.safeParse(item);
      if (!result.success) {
        throw new Error(`${file} case #${i + 1}: ${z.prettifyError(result.error)}`);
      }
      if (`${result.data.family}.yaml` !== file) {
        throw new Error(`${file}: case ${result.data.id} has family ${result.data.family}`);
      }
      cases.push(result.data);
    }
  }
  const ids = new Set<string>();
  for (const c of cases) {
    if (ids.has(c.id)) throw new Error(`Duplicate case id ${c.id}`);
    ids.add(c.id);
  }
  return cases;
}

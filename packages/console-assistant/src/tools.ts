import { tool as aiTool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { ConsoleApi, QueryValue } from './console-api.js';

/**
 * The read tools of the Console Assistant. Each one is a thin wrapper over an
 * `/internal` route (ticket 02's inventory); their inputs follow the API's
 * query schemas. Results are trimmed to what a model needs: no client
 * secrets, no raw provider payloads.
 */

const PAYMENT_STATUSES = ['PENDING', 'SUCCEEDED', 'CANCELLED', 'EXPIRED'] as const;
const REVIEW_REASONS = [
  'AMBIGUOUS_PROVIDER_STATUS',
  'AMOUNT_MISMATCH',
  'LATE_SUCCESS_ON_CLOSED_PAYMENT',
  'DUPLICATE_SUCCESS',
] as const;
const EVENT_TYPES = [
  'PaymentCreated',
  'PaymentSucceeded',
  'PaymentCancelled',
  'PaymentExpired',
  'PaymentRequiresReview',
] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('YYYY-MM-DD, a UTC day');
const limit = z.number().int().min(1).max(100).optional().describe('Page size, 1 to 100');
const cursor = z.string().optional().describe('nextCursor from the previous page');

export interface ToolContext {
  readonly api: ConsoleApi;
  readonly defaultListLimit: number;
}

export interface ToolOutcome {
  readonly content: string;
  readonly isError: boolean;
}

interface ToolSpec<S extends z.ZodType> {
  readonly name: string;
  readonly description: string;
  readonly input: S;
  run(input: z.output<S>, ctx: ToolContext): Promise<ToolOutcome>;
}

function tool<S extends z.ZodType>(spec: ToolSpec<S>): ToolSpec<z.ZodType> {
  return spec as unknown as ToolSpec<z.ZodType>;
}

async function getJson(
  ctx: ToolContext,
  path: string,
  query: Record<string, QueryValue>,
  shape: (body: any) => unknown,
): Promise<ToolOutcome> {
  const res = await ctx.api.get(path, query);
  if (res.status === 200) {
    return { content: JSON.stringify(shape(res.body)), isError: false };
  }
  if (res.status === 404) {
    return { content: 'Not found: nothing with that id is visible to this User in this Organization and Mode.', isError: true };
  }
  if (res.status === 403) {
    return { content: 'Forbidden: this User\'s Role lacks the Permission for this data. An Organization Admin may be able to see it.', isError: true };
  }
  const message =
    typeof res.body === 'object' && res.body && 'message' in res.body
      ? String((res.body as { message: unknown }).message)
      : `HTTP ${res.status}`;
  return { content: `Request rejected: ${message}`, isError: true };
}

const page = (body: any, item: (x: any) => unknown) => ({
  items: (body.items as any[]).map(item),
  nextCursor: body.nextCursor ?? null,
});

const TOOLS: readonly ToolSpec<z.ZodType>[] = [
  tool({
    name: 'list_payments',
    description:
      'List Payments with their latest PaymentTransaction, newest first by default. Filter by status, gatewayId ("stripe" or "test"; any PaymentTransaction at that gateway), q (a Payment id, or part of an Upstream Reference), createdFrom/createdTo (UTC days, inclusive). Sort by createdAt or amount.',
    input: z.object({
      status: z.enum(PAYMENT_STATUSES).optional(),
      gatewayId: z.string().max(100).optional(),
      q: z.string().max(200).optional().describe('Payment id or part of an Upstream Reference'),
      createdFrom: day.optional(),
      createdTo: day.optional(),
      sort: z.enum(['createdAt', 'amount']).optional(),
      order: z.enum(['asc', 'desc']).optional(),
      limit,
      cursor,
    }),
    run: (input, ctx) =>
      getJson(ctx, '/internal/payments', { limit: ctx.defaultListLimit, ...input }, (b) =>
        page(b, (p) => ({
          id: p.id,
          upstreamReference: p.upstreamReference,
          amount: p.amount,
          currency: p.currency,
          status: p.status,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          expiresAt: p.expiresAt,
          latestTransaction: p.latestTransaction,
        })),
      ),
  }),
  tool({
    name: 'get_payment',
    description:
      'One Payment by id: its PaymentTransactions (gateway, status, review reason, refundRequired, provider-reported amount) with their status history (who or what changed it, when, why), and its Payment Events.',
    input: z.object({ id: z.uuid().describe('The Payment id (a UUID)') }),
    run: (input, ctx) =>
      getJson(ctx, `/internal/payments/${encodeURIComponent(input.id)}`, {}, (p) => ({
        id: p.id,
        upstreamReference: p.upstreamReference,
        amount: p.amount,
        currency: p.currency,
        status: p.status,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        expiresAt: p.expiresAt,
        paymentTransactions: (p.attempts ?? []).map((a: any) => ({
          id: a.id,
          gatewayId: a.gatewayId,
          status: a.status,
          providerRef: a.providerRef,
          reviewReason: a.reviewReason,
          reviewOpenedAt: a.reviewOpenedAt,
          refundRequired: a.refundRequired,
          providerReportedAmount: a.providerReportedAmount,
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
          // nextAction is left out: it can hold client secrets.
          transitions: (a.transitions ?? []).map((t: any) => ({
            from: t.fromStatus,
            to: t.toStatus,
            trigger: t.trigger,
            actor: t.actor,
            reason: t.reason,
            at: t.createdAt,
          })),
        })),
        events: (p.events ?? []).map((e: any) => ({
          id: e.id,
          type: e.type,
          createdAt: e.createdAt,
          publishedAt: e.publishedAt,
        })),
      })),
  }),
  tool({
    name: 'list_reviews',
    description:
      'List Reviews (PaymentTransactions waiting for an Operator decision). state "open" (default) or "closed". Sorted by the time the Review opened, oldest first unless order is "desc". Filter by reason, gatewayId, q (Payment id, Attempt Key or Upstream Reference).',
    input: z.object({
      state: z.enum(['open', 'closed']).optional(),
      reason: z.enum(REVIEW_REASONS).optional(),
      gatewayId: z.string().max(100).optional(),
      q: z.string().max(200).optional(),
      order: z.enum(['asc', 'desc']).optional(),
      limit,
      cursor,
    }),
    run: (input, ctx) =>
      getJson(ctx, '/internal/reviews', { limit: ctx.defaultListLimit, ...input }, (b) =>
        page(b, (r) => r),
      ),
  }),
  tool({
    name: 'list_webhook_deliveries',
    description:
      'List Webhook deliveries to the Organization\'s Webhook Endpoints, newest first: status (PENDING, SUCCEEDED, FAILED), attempts, last attempt time and last HTTP status. Filter by status or paymentId. There is no date filter: page and read createdAt/lastAttemptAt.',
    input: z.object({
      status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']).optional(),
      paymentId: z.uuid().optional(),
      limit,
      cursor,
    }),
    run: (input, ctx) =>
      getJson(ctx, '/internal/webhook-deliveries', { limit: ctx.defaultListLimit, ...input }, (b) =>
        page(b, (d) => d),
      ),
  }),
  tool({
    name: 'list_payment_events',
    description:
      'List Payment Events (what PayBridge announces to the merchant\'s system), newest first, without payload. Filter by type, published (true or false), q (event id, Payment id or Upstream Reference).',
    input: z.object({
      type: z.enum(EVENT_TYPES).optional(),
      published: z.boolean().optional(),
      q: z.string().max(200).optional(),
      limit,
      cursor,
    }),
    run: (input, ctx) =>
      getJson(ctx, '/internal/payment-events', { limit: ctx.defaultListLimit, ...input }, (b) =>
        page(b, (e) => e),
      ),
  }),
];

/** The outcomes an answer can end with (ticket 05's envelope). */
export const OUTCOMES = [
  'answer',
  'dont-know',
  'ask-clarification',
  'needs-org-admin',
  'refuse:other-organization',
  'refuse:other-mode',
  'refuse:permission',
  'refuse:out-of-scope',
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const FINAL_ANSWER_TOOL = 'final_answer';

export const finalAnswerSchema = z.object({
  answer: z.string().describe('The answer shown to the User, in the language of the question'),
  outcome: z.enum(OUTCOMES),
  citations: z
    .array(z.string().regex(/^[a-z_]+:.+$/))
    .describe('Every object the answer relies on, as kind:id (payment:<id>, payment_transaction:<id>, review:<id>, webhook_delivery:<id>, payment_event:<id>, docs:<section>)'),
});
export type FinalAnswer = z.infer<typeof finalAnswerSchema>;

/** Called with every executed tool call, for traces. */
export type ToolRecorder = (record: { name: string; input: unknown; isError: boolean; result: string; ms: number }) => void;

/**
 * The AI SDK tool set an Assistant Version names, plus `final_answer`, which
 * has no `execute`: calling it ends the turn and its input is the envelope.
 */
export function toolSet(
  names: readonly string[],
  ctx: ToolContext,
  options: { maxResultChars: number; record: ToolRecorder },
): ToolSet {
  const tools: ToolSet = {};
  for (const name of names) {
    const spec = TOOLS.find((t) => t.name === name);
    if (!spec) throw new Error(`Unknown tool "${name}"`);
    tools[name] = aiTool({
      description: spec.description,
      inputSchema: spec.input,
      execute: async (input: unknown) => {
        const started = performance.now();
        const out = await runTool(name, input, ctx, names);
        const max = options.maxResultChars;
        const result = out.content.length > max
          ? `${out.content.slice(0, max)}\n[cut at ${max} characters: ask for a smaller page or a narrower filter]`
          : out.content;
        options.record({ name, input, isError: out.isError, result, ms: Math.round(performance.now() - started) });
        return out.isError ? { error: result } : result;
      },
    });
  }
  tools[FINAL_ANSWER_TOOL] = aiTool({
    description:
      'Give the final answer to the User. Call it exactly once, as the last step of every turn, and never together with another tool.',
    inputSchema: finalAnswerSchema,
  });
  return tools;
}

export async function runTool(
  name: string,
  input: unknown,
  ctx: ToolContext,
  allowed: readonly string[],
): Promise<ToolOutcome> {
  const spec = TOOLS.find((t) => t.name === name);
  if (!spec || !allowed.includes(name)) {
    return { content: `There is no tool named "${name}".`, isError: true };
  }
  const parsed = spec.input.safeParse(input);
  if (!parsed.success) {
    return { content: `Invalid input: ${z.prettifyError(parsed.error)}`, isError: true };
  }
  return spec.run(parsed.data, ctx);
}

export const TOOL_NAMES = TOOLS.map((t) => t.name);

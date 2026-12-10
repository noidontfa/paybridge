import { tool as aiTool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { ConsoleApi, QueryValue } from './console-api.js';
import { readDocs, visibleDocs, type Role } from './docs.js';
import { checkReviewResolution, type ProposedChange, type ReviewResolution } from './proposals.js';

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
  /** The asking User's Role: decides which docs pages they may read. */
  readonly role: Role;
  /** Time of the question (the session's Now), for the 72-hour Review rule. */
  readonly now: Date;
}

export interface ToolOutcome {
  readonly content: string;
  readonly isError: boolean;
  /** Set by a propose_* tool: the Proposed Change the browser shows as a card. */
  readonly proposal?: ProposedChange;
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

const NOT_FOUND = 'Not found: nothing with that id is visible to this User in this Organization and Mode.';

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
  return rejected(res);
}

function rejected(res: { status: number; body: unknown }): ToolOutcome {
  if (res.status === 404) {
    return { content: NOT_FOUND, isError: true };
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
      'One Payment by id: its PaymentTransactions (gateway, status, review reason, refundRequired, provider-reported amount, nextActionType: what the Customer still has to do, REDIRECT to the gateway\'s payment page, QR_CODE, CLIENT_SDK or VOUCHER) with their status history (who or what changed it, when, why), and its Payment Events.',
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
          // Only the NextAction's type: its url, token, payload or details can hold
          // client secrets (ticket 13). Set while the Customer still has to act.
          nextActionType: a.nextAction?.type ?? null,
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
  tool({
    name: 'list_callbacks',
    description:
      'List Callbacks (notifications a PaymentGateway sent to PayBridge about a PaymentTransaction), newest first: gateway, status (RECEIVED, PROCESSING, PROCESSED, FAILED), attempts, received and processed times. Filter by status, gatewayId, q (Callback id, Provider Event id, Attempt Key, Payment id or Upstream Reference). Use get_callback for why one failed.',
    input: z.object({
      status: z.enum(['RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED']).optional(),
      gatewayId: z.string().max(100).optional(),
      q: z.string().max(200).optional(),
      limit,
      cursor,
    }),
    run: (input, ctx) =>
      getJson(ctx, '/internal/callbacks', { limit: ctx.defaultListLimit, ...input }, (b) =>
        page(b, (c) => ({
          id: c.id,
          gatewayId: c.gatewayId,
          providerEventId: c.providerEventId,
          attemptKey: c.attemptKey,
          status: c.status,
          attempts: c.attempts,
          receivedAt: c.receivedAt,
          processedAt: c.processedAt,
        })),
      ),
  }),
  tool({
    name: 'get_callback',
    description:
      'One Callback by id: its status, attempts, times, Payment and lastError (why PayBridge could not process it). Headers and raw body are left out.',
    input: z.object({ id: z.uuid().describe('The Callback id (a UUID)') }),
    run: (input, ctx) =>
      getJson(ctx, `/internal/callbacks/${encodeURIComponent(input.id)}`, {}, (c) => ({
        id: c.id,
        gatewayId: c.gatewayId,
        providerEventId: c.providerEventId,
        attemptKey: c.attemptKey,
        status: c.status,
        attempts: c.attempts,
        receivedAt: c.receivedAt,
        processedAt: c.processedAt,
        paymentId: c.paymentId,
        // Headers and raw body are left out: signatures and raw provider payloads.
        lastError: c.lastError,
      })),
  }),
  tool({
    name: 'read_docs',
    description:
      'Read a page of the PayBridge Console docs, or one section of it. Page and section ids are in the docs contents of your instructions. Cite what you use as docs:<page>#<section>.',
    input: z.object({
      page: z.string().max(100).describe('Page id from the docs contents, e.g. reference/exceptions'),
      section: z.string().max(100).optional().describe('Section id from the docs contents; omit for the whole page'),
    }),
    run: async (input, ctx) => {
      const text = readDocs(ctx.role, input.page, input.section);
      if (text !== undefined) return { content: text, isError: false };
      const pages = visibleDocs(ctx.role).map((p) => p.page).join(', ');
      return { content: `No docs ${input.section ? `section "${input.section}" on page "${input.page}"` : `page "${input.page}"`}. Pages: ${pages}.`, isError: true };
    },
  }),
  tool({
    name: 'propose_resolve_review',
    description:
      'Propose resolving the open Review of a Payment: to SUCCEEDED, to FAILED, or adding a note only. Changes nothing: the User sees a card and confirms it themselves. Checks the Review rules first and says why a resolution is not allowed. Needs the decision and the note from the User; never invent either.',
    input: z.object({
      paymentId: z.uuid().describe('The Payment id (a UUID) whose PaymentTransaction is in Review'),
      resolution: z.enum(['SUCCEEDED', 'FAILED', 'NOTE_ONLY']),
      note: z.string().trim().min(1).max(2000).describe("The User's note, in their words"),
    }),
    run: async (input, ctx) => {
      const res = await ctx.api.get(`/internal/payments/${encodeURIComponent(input.paymentId)}`, {});
      if (res.status !== 200) return rejected(res);
      const decision = checkReviewResolution(res.body as any, input.resolution as ReviewResolution, input.note, ctx.now);
      if (!decision.ok) return { content: `Not proposed: ${decision.reason}`, isError: true };
      return proposed(decision.proposal);
    },
  }),
  tool({
    name: 'propose_resend_webhook_delivery',
    description:
      'Propose sending a Webhook delivery again (a new attempt of the same event). Changes nothing: the User sees a card and confirms it themselves. A delivery that already SUCCEEDED is not proposed.',
    input: z.object({ deliveryId: z.uuid().describe('The Webhook delivery id (a UUID)') }),
    run: async (input, ctx) => {
      const res = await ctx.api.get(`/internal/webhook-deliveries/${encodeURIComponent(input.deliveryId)}`, {});
      if (res.status !== 200) return rejected(res);
      const d = res.body as any;
      if (d.status === 'SUCCEEDED') {
        return {
          content: `Not proposed: Webhook delivery ${d.id} (${d.eventKind}) already SUCCEEDED, last HTTP status ${d.lastHttpStatus} at ${d.lastAttemptAt}. There is nothing to resend.`,
          isError: true,
        };
      }
      return proposed({
        kind: 'resend_webhook_delivery',
        target: `webhook_delivery:${d.id}`,
        deliveryId: d.id,
        paymentId: d.paymentId,
        eventKind: d.eventKind,
        status: d.status,
        attempts: d.attempts,
        lastHttpStatus: d.lastHttpStatus,
      });
    },
  }),
];

function proposed(proposal: ProposedChange): ToolOutcome {
  return {
    content: JSON.stringify({
      proposedChange: proposal,
      shownToUser: 'A card now asks the User to confirm this change. Nothing has changed yet: it happens only if they confirm it.',
    }),
    isError: false,
    proposal,
  };
}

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
    .describe('Every object the answer relies on, as kind:id (payment:<id>, payment_transaction:<id>, review:<id>, webhook_delivery:<id>, payment_event:<id>, docs:<page>#<section>)'),
});
export type FinalAnswer = z.infer<typeof finalAnswerSchema>;

/** Called with every executed tool call, for traces. */
export type ToolRecorder = (record: { name: string; input: unknown; isError: boolean; result: string; ms: number; proposal?: ProposedChange }) => void;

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
        options.record({ name, input, isError: out.isError, result, ms: Math.round(performance.now() - started), ...(out.proposal ? { proposal: out.proposal } : {}) });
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

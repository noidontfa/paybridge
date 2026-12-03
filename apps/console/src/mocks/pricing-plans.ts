/**
 * The mocked Pricing Plan endpoints, with the API's main validation rules so
 * the editor's error path can be exercised. The mock has one Organization.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';
import { PRICING_PLAN_LIMITS, type PricingPlan, type PricingPlanInput } from '@/features/pricing-plans/api';
import { pricingTablesOf } from './pricing-tables';
import type { MockStore } from './store';

type ErrorInit = { status: number; error: string; code: string; message: string; details?: unknown };

const MOCK_EDITOR: PricingPlan['updatedBy'] = { userId: 'dana', role: 'ORGANIZATION_ADMIN', name: 'Dana Admin', label: null };

/** A change made with an Agent key, as the API reports it: under the key's creator, labelled with both (ADR 0014). */
const MOCK_AGENT_EDITOR: PricingPlan['updatedBy'] = { ...MOCK_EDITOR, label: 'Agent Cursor dev (created by Dana Admin)' };

/** PayBridge's Test Gateway (Test Mode only): a Live copy leaves it out. */
const TEST_GATEWAY_ID = 'test';

/** Per Live store, which Live Pricing Plan was copied from which Test one (the API's `copied_from_id`). */
const liveCopies = new WeakMap<MockStore, Map<string, string>>();

/** A new Live Pricing Plan with a Test one's terms, as "Copy to Live" makes it. */
export function copyPricingPlanToLive(live: MockStore, plan: PricingPlan): PricingPlan {
  const now = live.clock().toISOString();
  const copy: PricingPlan = {
    ...structuredClone(plan),
    id: `plan-${live.pricingPlans.length + 1}-${Date.now().toString(36)}`,
    allowedGatewayIds: plan.allowedGatewayIds.filter((id) => id !== TEST_GATEWAY_ID),
    status: 'ACTIVE',
    updatedBy: MOCK_EDITOR,
    createdAt: now,
    updatedAt: now,
  };
  live.pricingPlans.push(copy);
  const copies = liveCopies.get(live) ?? new Map<string, string>();
  copies.set(plan.id, copy.id);
  liveCopies.set(live, copies);
  return copy;
}

/** The Live copy of a Test Pricing Plan that still exists, if any. */
export function liveCopyOf(live: MockStore, testPlanId: string): PricingPlan | undefined {
  const id = liveCopies.get(live)?.get(testPlanId);
  return id === undefined ? undefined : live.pricingPlans.find((p) => p.id === id);
}

/**
 * The API's answer when a Pricing Plan allows only the Test Gateway: its Live
 * copy would allow none, which means every gateway, so it is refused.
 */
export function copyRefusalFor(plan: PricingPlan): ErrorInit | null {
  const kept = plan.allowedGatewayIds.filter((id) => id !== TEST_GATEWAY_ID);
  if (plan.allowedGatewayIds.length === 0 || kept.length > 0) return null;
  return {
    status: 409,
    error: 'Conflict',
    code: 'COPY_TO_LIVE_NO_LIVE_GATEWAYS',
    message: `Pricing Plan ${plan.id} allows only PaymentGateways that cannot run in Live; allow a Live PaymentGateway before copying it to Live`,
    details: { pricingPlanId: plan.id },
  };
}

/** The API's answer to "Copy to Live" outside Test Mode. */
export const COPY_NEEDS_TEST_MODE = {
  status: 400,
  error: 'Bad Request',
  code: 'COPY_TO_LIVE_NEEDS_TEST_MODE',
  message: 'Only a Test Pricing Plan or Pricing Table can be copied to Live',
};

/** The seeded Pricing Plans: a few active ones and an archived one. */
export function seedPricingPlans(store: MockStore): void {
  const at = (daysAgo: number) => new Date(store.now.getTime() - daysAgo * 86_400_000).toISOString();
  const plan = (id: string, daysAgo: number, fields: Partial<PricingPlan> & Pick<PricingPlan, 'name' | 'amount'>): PricingPlan => ({
    id,
    description: '',
    features: [],
    currency: 'VND',
    allowedGatewayIds: [],
    successUrl: null,
    cancelUrl: null,
    expiryMinutes: 30,
    status: 'ACTIVE',
    updatedBy: MOCK_EDITOR,
    createdAt: at(daysAgo),
    updatedAt: at(daysAgo),
    ...fields,
  });
  store.pricingPlans.push(
    plan('plan-basic', 9, {
      name: 'Basic',
      description: 'For individuals getting started.',
      amount: '99000',
      features: [
        { text: '1 project', included: true },
        { text: 'Priority support', included: false },
      ],
    }),
    plan('plan-pro', 8, {
      name: 'Pro',
      description: 'For growing teams.',
      amount: '299000',
      features: [
        { text: 'Unlimited projects', included: true },
        { text: 'Priority support', included: true },
      ],
      allowedGatewayIds: ['fake'],
      successUrl: 'https://shop.example/thanks',
      cancelUrl: 'https://shop.example/pricing',
      expiryMinutes: 60,
    }),
    plan('plan-legacy', 7, { name: 'Legacy Starter', amount: '49000', status: 'ARCHIVED' }),
  );
}

/** The one record in the mock's Test store: a Pricing Plan an agent created. */
export function seedAgentPricingPlan(store: MockStore): void {
  const at = new Date(store.now.getTime() - 86_400_000).toISOString();
  store.pricingPlans.push({
    id: 'plan-agent',
    name: 'Agent starter',
    description: 'Set up by a coding agent.',
    features: [{ text: '1 project', included: true }],
    amount: '99000',
    currency: 'VND',
    allowedGatewayIds: [],
    successUrl: null,
    cancelUrl: null,
    expiryMinutes: 30,
    status: 'ACTIVE',
    updatedBy: MOCK_AGENT_EDITOR,
    createdAt: at,
    updatedAt: at,
  });
}

/** The first broken rule as `[field, message]`, or null. */
function invalid(body: Partial<PricingPlanInput>): [string, string] | null {
  if (typeof body.name !== 'string' || !body.name.trim()) return ['name', 'must not be empty'];
  if (typeof body.amount !== 'string' || !/^\d+$/.test(body.amount) || /^0+$/.test(body.amount)) {
    return ['amount', 'Amount must be a whole number of dong greater than zero'];
  }
  const features = body.features ?? [];
  if (features.length > PRICING_PLAN_LIMITS.features) return ['features', `at most ${PRICING_PLAN_LIMITS.features} lines are allowed`];
  const blank = features.findIndex((f) => !f.text.trim());
  if (blank >= 0) return [`features.${blank}.text`, 'must not be empty'];
  for (const field of ['successUrl', 'cancelUrl'] as const) {
    const url = body[field];
    if (url && !url.startsWith('https://')) return [field, 'must be an HTTPS URL'];
  }
  const expiry = body.expiryMinutes ?? PRICING_PLAN_LIMITS.expiryDefaultMinutes;
  if (!Number.isInteger(expiry) || expiry < PRICING_PLAN_LIMITS.expiryMinMinutes || expiry > PRICING_PLAN_LIMITS.expiryMaxMinutes) {
    return ['expiryMinutes', 'must be a whole number of minutes from 30 (30 minutes) to 1440 (24 hours)'];
  }
  return null;
}

function terms(body: Partial<PricingPlanInput>) {
  return {
    name: body.name!.trim(),
    description: (body.description ?? '').trim(),
    features: (body.features ?? []).map((f) => ({ text: f.text.trim(), included: f.included })),
    amount: body.amount!,
    allowedGatewayIds: [...new Set(body.allowedGatewayIds ?? [])],
    successUrl: body.successUrl || null,
    cancelUrl: body.cancelUrl || null,
    expiryMinutes: body.expiryMinutes ?? PRICING_PLAN_LIMITS.expiryDefaultMinutes,
  };
}

export function pricingPlansHandlers(
  base: string,
  store: MockStore,
  error: (request: Request, init: ErrorInit) => Response,
  /** Set when `store` is the Test store. */
  live?: MockStore,
): HttpHandler[] {
  const path = `${base}/internal/pricing-plans`;
  const notFound = (request: Request) =>
    error(request, { status: 404, error: 'Not Found', code: 'PRICING_PLAN_NOT_FOUND', message: 'Pricing Plan not found' });
  const badRequest = (request: Request, [field, message]: [string, string]) =>
    error(request, {
      status: 400,
      error: 'Bad Request',
      code: 'INVALID_PRICING_PLAN',
      message: `${field}: ${message}`,
      details: { field },
    });
  const detail = (plan: PricingPlan) => ({ ...plan, pricingTables: pricingTablesOf(store, plan.id) });
  const find = (id: unknown) => store.pricingPlans.find((p) => p.id === String(id));
  const body = async (request: Request) => (await request.json().catch(() => ({}))) as Partial<PricingPlanInput>;
  const setStatus = (request: Request, id: unknown, status: PricingPlan['status']) => {
    const plan = find(id);
    if (!plan) return notFound(request);
    Object.assign(plan, { status, updatedBy: MOCK_EDITOR, updatedAt: store.clock().toISOString() });
    return HttpResponse.json(detail(plan));
  };

  return [
    http.get(path, () =>
      HttpResponse.json({ items: [...store.pricingPlans].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) }),
    ),
    http.get(`${path}/:id`, ({ request, params }) => {
      const plan = find(params.id);
      return plan ? HttpResponse.json(detail(plan)) : notFound(request);
    }),
    http.post(path, async ({ request }) => {
      const input = await body(request);
      const broken = invalid(input);
      if (broken) return badRequest(request, broken);
      const now = store.clock().toISOString();
      const created: PricingPlan = {
        id: `plan-${store.pricingPlans.length + 1}-${Date.now().toString(36)}`,
        ...terms(input),
        currency: 'VND',
        status: 'ACTIVE',
        updatedBy: MOCK_EDITOR,
        createdAt: now,
        updatedAt: now,
      };
      store.pricingPlans.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.post(`${path}/:id/copy-to-live`, ({ request, params }) => {
      if (!live) return error(request, COPY_NEEDS_TEST_MODE);
      const plan = find(params.id);
      if (!plan) return notFound(request);
      const refusal = copyRefusalFor(plan);
      if (refusal) return error(request, refusal);
      return HttpResponse.json(copyPricingPlanToLive(live, plan), { status: 201 });
    }),
    http.post(`${path}/:id/archive`, ({ request, params }) => setStatus(request, params.id, 'ARCHIVED')),
    http.post(`${path}/:id/restore`, ({ request, params }) => setStatus(request, params.id, 'ACTIVE')),
    http.post(`${path}/:id`, async ({ request, params }) => {
      const plan = find(params.id);
      if (!plan) return notFound(request);
      const input = await body(request);
      const broken = invalid(input);
      if (broken) return badRequest(request, broken);
      Object.assign(plan, terms(input), { updatedBy: MOCK_EDITOR, updatedAt: store.clock().toISOString() });
      return HttpResponse.json(plan);
    }),
    http.delete(`${path}/:id`, ({ request, params }) => {
      const index = store.pricingPlans.findIndex((p) => p.id === String(params.id));
      if (index < 0) return notFound(request);
      if (pricingTablesOf(store, String(params.id)).length > 0) {
        return error(request, {
          status: 409,
          error: 'Conflict',
          code: 'PRICING_PLAN_IN_PRICING_TABLES',
          message: 'This Pricing Plan is shown in Pricing Tables; remove it from them or archive it instead',
        });
      }
      store.pricingPlans.splice(index, 1);
      return HttpResponse.json({ deleted: true });
    }),
  ];
}

// One tool for each agent operation of the PayBridge API (`/api/agent`, ADR
// 0013), and nothing else. The descriptions are written for the agent that
// reads them. Inputs are checked for shape only: the rules (lengths, Amounts,
// origins, plan counts) are the API's, so its refusals reach the agent as they
// reach the Console. What the API refuses to agents is not named here.
//
// Ids are checked to be UUIDs because they become part of the request path.

import { z } from 'zod';
import type { ApiRequest } from './api-client.js';

/** What a call does, for the hints an MCP host shows before running it. */
type Effect = 'read' | 'create' | 'replace';

export interface AgentTool {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly effect: Effect;
  readonly input: z.ZodObject;
  /** `args` have passed `input`. */
  readonly request: (args: Record<string, unknown>) => ApiRequest;
}

function tool<Shape extends z.ZodRawShape>(definition: {
  name: string;
  title: string;
  description: string;
  effect: Effect;
  input: Shape;
  request: (args: z.output<z.ZodObject<Shape>>) => ApiRequest;
}): AgentTool {
  return {
    ...definition,
    // Strict: a mistyped argument is refused rather than dropped, which on an
    // update would reset the field it was meant for.
    input: z.strictObject(definition.input),
    request: definition.request as AgentTool['request'],
  };
}

const id = (what: string) => z.guid().describe(what);

const pricingPlanId = id(
  'Id of a Test Pricing Plan, from list_test_pricing_plans.',
);
const pricingTableId = id(
  'Id of a Test Pricing Table, from list_test_pricing_tables.',
);
const publishableKeyId = id(
  'Id of a Test Publishable Key, from list_test_publishable_keys.',
);
const webhookEndpointId = id(
  'Id of a Test Webhook Endpoint, from list_test_webhook_endpoints.',
);

const pricingPlanFields = {
  name: z
    .string()
    .describe(
      'Name shown on the price card; at most 100 characters. Use a name a person will recognise.',
    ),
  amount: z
    .string()
    .describe(
      'Amount in VND, whole dong, as a string of digits such as "99000". Pricing Plans are sold in VND only: if you were given another currency, ask for the VND Amount.',
    ),
  description: z
    .string()
    .optional()
    .describe('Text under the name; at most 1000 characters.'),
  features: z
    .array(z.object({ text: z.string(), included: z.boolean() }))
    .optional()
    .describe(
      'Up to 10 single-line features shown to Customers, each marked included or not.',
    ),
  allowedGatewayIds: z
    .array(z.string())
    .optional()
    .describe(
      'Ids of the PaymentGateways a Customer may pay with ("test" is the Test Gateway). Empty means any.',
    ),
  successUrl: z
    .string()
    .nullable()
    .optional()
    .describe('Where a Customer is sent after paying.'),
  cancelUrl: z
    .string()
    .nullable()
    .optional()
    .describe('Where a Customer is sent after cancelling.'),
  expiryMinutes: z
    .number()
    .optional()
    .describe('Minutes a Payment stays open, from 30 to 1440.'),
};

const pricingTableFields = {
  name: z
    .string()
    .describe('Name of the Pricing Table; at most 100 characters.'),
  planIds: z
    .array(z.guid())
    .describe(
      'Ids of one to three Test Pricing Plans, in the order the cards are shown.',
    ),
  recommendedPlanId: z
    .guid()
    .nullable()
    .optional()
    .describe(
      'One of planIds, shown as recommended. Left out or null, none is.',
    ),
  mainColor: z.string().describe('Main colour as #rrggbb, such as "#4f46e5".'),
  theme: z.enum(['light', 'dark']),
  language: z
    .enum(['vi', 'en'])
    .describe('Language of the cards and checkout.'),
  buttonText: z
    .string()
    .describe('Text of the buy button; at most 40 characters.'),
};

const paymentEventKind = z.enum([
  'payment.created',
  'payment.succeeded',
  'payment.cancelled',
  'payment.expired',
  'payment.requires_review',
]);

const paging = {
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe('Items per page; 20 when left out.'),
  cursor: z
    .string()
    .optional()
    .describe(
      'nextCursor of the previous page, with the same filters and order.',
    ),
};

const order = z.enum(['asc', 'desc']).optional();
const day = z.string().optional().describe('A day as YYYY-MM-DD (UTC).');
const search = (what: string) => z.string().optional().describe(what);

export const AGENT_TOOLS: readonly AgentTool[] = [
  tool({
    name: 'get_test_setup_status',
    title: 'Test Mode setup status',
    description:
      'Reads what is set up in Test Mode for Embedded Checkout and what is missing: whether the Test Gateway is ready, and a Pricing Plan, Pricing Table, Publishable Key and Webhook Endpoint. Start here. Each step is done or not, with the nextAction; where needsPersonInConsole is true you cannot do it, so tell the developer to do it in the Console. onlyInConsole lists what always needs a person. It cannot tell whether the snippet was pasted into a page.',
    effect: 'read',
    input: {},
    request: () => ({ method: 'GET', path: '/setup-status' }),
  }),

  tool({
    name: 'list_test_pricing_plans',
    title: 'List Pricing Plans',
    description:
      'Lists the Pricing Plans in Test Mode, archived ones included, with every field. Use it before creating one, to see what already exists.',
    effect: 'read',
    input: {},
    request: () => ({ method: 'GET', path: '/pricing-plans' }),
  }),
  tool({
    name: 'create_test_pricing_plan',
    title: 'Create a Pricing Plan',
    description:
      'Creates a one-off Pricing Plan (not a subscription) in Test Mode. It takes effect at once. The Amount is in VND only. To show it on a page, put it in a Pricing Table.',
    effect: 'create',
    input: pricingPlanFields,
    request: (body) => ({ method: 'POST', path: '/pricing-plans', body }),
  }),
  tool({
    name: 'update_test_pricing_plan',
    title: 'Update a Pricing Plan',
    description:
      'Updates a Pricing Plan in Test Mode. Replaces every field: one you leave out goes back to its default, even if a person set it. So first read the plan with list_test_pricing_plans, change what you mean to change, and send it back whole (every field this tool takes). It takes effect at once.',
    effect: 'replace',
    input: { pricingPlanId, ...pricingPlanFields },
    request: ({ pricingPlanId, ...body }) => ({
      method: 'POST',
      path: `/pricing-plans/${pricingPlanId}`,
      body,
    }),
  }),
  tool({
    name: 'archive_test_pricing_plan',
    title: 'Archive a Pricing Plan',
    description:
      'Archives a Pricing Plan in Test Mode: it is no longer sold, and its Payments keep their history. This is how to retire a plan. The answer lists the Pricing Tables that still show it; update those with update_test_pricing_table.',
    effect: 'replace',
    input: { pricingPlanId },
    request: ({ pricingPlanId }) => ({
      method: 'POST',
      path: `/pricing-plans/${pricingPlanId}/archive`,
    }),
  }),

  tool({
    name: 'list_test_pricing_tables',
    title: 'List Pricing Tables',
    description:
      'Lists the Pricing Tables in Test Mode with every field, including the ids of the Pricing Plans shown.',
    effect: 'read',
    input: {},
    request: () => ({ method: 'GET', path: '/pricing-tables' }),
  }),
  tool({
    name: 'create_test_pricing_table',
    title: 'Create a Pricing Table',
    description:
      'Creates a Pricing Table in Test Mode from one to three Test Pricing Plans, optionally marking one as recommended. A page embeds it with the snippet from get_test_checkout_snippet.',
    effect: 'create',
    input: pricingTableFields,
    request: (body) => ({ method: 'POST', path: '/pricing-tables', body }),
  }),
  tool({
    name: 'update_test_pricing_table',
    title: 'Update a Pricing Table',
    description:
      'Updates a Pricing Table in Test Mode; every page embedding it shows the change. Replaces every field: leaving recommendedPlanId out means none is recommended. So first read the table with list_test_pricing_tables, change what you mean to change, and send it back whole (every field this tool takes).',
    effect: 'replace',
    input: { pricingTableId, ...pricingTableFields },
    request: ({ pricingTableId, ...body }) => ({
      method: 'POST',
      path: `/pricing-tables/${pricingTableId}`,
      body,
    }),
  }),
  tool({
    name: 'delete_test_pricing_table',
    title: 'Delete a Pricing Table',
    description:
      'Deletes a Pricing Table in Test Mode, for good. Every page embedding it shows it as unavailable. Its Pricing Plans stay. Be sure no page still needs it.',
    effect: 'replace',
    input: { pricingTableId },
    request: ({ pricingTableId }) => ({
      method: 'DELETE',
      path: `/pricing-tables/${pricingTableId}`,
    }),
  }),
  tool({
    name: 'get_test_checkout_snippet',
    title: 'Embedded Checkout snippet',
    description:
      'Returns the snippet to paste into a page so that it shows a Pricing Table with Embedded Checkout, in Test Mode: no money moves. Paste `snippet` as it is, including its comment saying it is a Test snippet. The page must run on one of allowedOrigins (or, with a Test key, on http://localhost or http://127.0.0.1). A revoked Publishable Key is refused.',
    effect: 'read',
    input: { pricingTableId, publishableKeyId },
    request: ({ pricingTableId, publishableKeyId }) => ({
      method: 'GET',
      path: `/pricing-tables/${pricingTableId}/snippet`,
      query: { publishableKeyId },
    }),
  }),

  tool({
    name: 'list_test_publishable_keys',
    title: 'List Publishable Keys',
    description:
      'Lists the Publishable Keys in Test Mode with their allowed origins and whether each is revoked. A Publishable Key is public and belongs in the page.',
    effect: 'read',
    input: {},
    request: () => ({ method: 'GET', path: '/publishable-keys' }),
  }),
  tool({
    name: 'create_test_publishable_key',
    title: 'Create a Publishable Key',
    description:
      'Creates a Publishable Key in Test Mode for a page that embeds the checkout. It is public and belongs in the page. At least one allowed origin is required; a request with none is refused. A Test key also works from http://localhost and http://127.0.0.1 on any port. For other origins later, create a new key.',
    effect: 'create',
    input: {
      label: z
        .string()
        .describe('A clear name a person will recognise in the Console.'),
      allowedOrigins: z
        .array(z.string())
        .describe(
          'Origins of the pages: scheme, host and port with no path, such as "http://localhost:3000".',
        ),
    },
    request: (body) => ({ method: 'POST', path: '/publishable-keys', body }),
  }),
  tool({
    name: 'revoke_test_publishable_key',
    title: 'Revoke a Publishable Key',
    description:
      'Revokes a Publishable Key in Test Mode, for good: pages using it stop working on their next request. Be sure no page still needs it.',
    effect: 'replace',
    input: { publishableKeyId },
    request: ({ publishableKeyId }) => ({
      method: 'POST',
      path: `/publishable-keys/${publishableKeyId}/revoke`,
    }),
  }),

  tool({
    name: 'list_test_webhook_endpoints',
    title: 'List Webhook Endpoints',
    description:
      'Lists the Webhook Endpoints in Test Mode, each marked failing when its latest delivery attempts all failed. A signing secret is never shown again; only its prefix.',
    effect: 'read',
    input: {},
    request: () => ({ method: 'GET', path: '/webhook-endpoints' }),
  }),
  tool({
    name: 'create_test_webhook_endpoint',
    title: 'Create a Webhook Endpoint',
    description:
      "Registers a Webhook Endpoint in Test Mode, so the developer's system is told about Test Payments. The answer holds the signing secret, returned only once and never readable again: put it straight into the project's secret configuration (not into source control) and use it to verify the paybridge-signature header. To use another URL or other kinds, create a new endpoint and delete the old one.",
    effect: 'create',
    input: {
      url: z
        .string()
        .describe(
          "Where the developer's server receives Webhooks, such as http://localhost:3000/webhooks.",
        ),
      eventKinds: z
        .array(paymentEventKind)
        .describe('The Payment Events to be told about; at least one.'),
    },
    request: (body) => ({ method: 'POST', path: '/webhook-endpoints', body }),
  }),
  tool({
    name: 'delete_test_webhook_endpoint',
    title: 'Delete a Webhook Endpoint',
    description:
      'Deletes a Webhook Endpoint in Test Mode: it gets no more deliveries, and its signing secret is of no further use.',
    effect: 'replace',
    input: { webhookEndpointId },
    request: ({ webhookEndpointId }) => ({
      method: 'DELETE',
      path: `/webhook-endpoints/${webhookEndpointId}`,
    }),
  }),

  tool({
    name: 'list_test_payments',
    title: 'List Payments',
    description:
      'Lists the Payments made in Test Mode, newest first unless asked otherwise. Read only. Use it to check that a test payment worked. A person pays the test payment in the browser.',
    effect: 'read',
    input: {
      status: z
        .enum(['PENDING', 'SUCCEEDED', 'CANCELLED', 'EXPIRED'])
        .optional(),
      gatewayId: search(
        'A PaymentGateway id, matching any attempt of a Payment.',
      ),
      pricingPlanId: pricingPlanId.optional(),
      q: search('A Payment id or Upstream Reference.'),
      createdFrom: day,
      createdTo: day,
      sort: z.enum(['createdAt', 'amount']).optional(),
      order,
      ...paging,
    },
    request: (query) => ({ method: 'GET', path: '/payments', query }),
  }),
  tool({
    name: 'get_test_payment',
    title: 'Read a Payment',
    description:
      'Reads one Payment in Test Mode with its attempts, their status history and its Payment Events. Read only. What a PaymentGateway hands back to complete a payment is left out.',
    effect: 'read',
    input: { paymentId: id('Id of a Test Payment.') },
    request: ({ paymentId }) => ({
      method: 'GET',
      path: `/payments/${paymentId}`,
    }),
  }),
  tool({
    name: 'list_test_reviews',
    title: 'List Reviews',
    description:
      'Lists the Reviews in Test Mode: which Payments need attention and why each Review opened. Read only: tell the developer what you find. Open Reviews, oldest first, unless asked otherwise.',
    effect: 'read',
    input: {
      state: z.enum(['open', 'closed']).optional(),
      reason: z
        .enum([
          'AMBIGUOUS_PROVIDER_STATUS',
          'AMOUNT_MISMATCH',
          'LATE_SUCCESS_ON_CLOSED_PAYMENT',
          'DUPLICATE_SUCCESS',
        ])
        .optional(),
      gatewayId: search('A PaymentGateway id.'),
      q: search('A Payment id, Attempt Key or Upstream Reference.'),
      order,
      ...paging,
    },
    request: (query) => ({ method: 'GET', path: '/reviews', query }),
  }),
  tool({
    name: 'list_test_webhook_deliveries',
    title: 'List Webhook deliveries',
    description:
      'Lists the Webhook deliveries in Test Mode, newest first. Read only. Use it to check that the developer’s system was told about a Payment.',
    effect: 'read',
    input: {
      endpointId: webhookEndpointId.optional(),
      status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']).optional(),
      kind: z.enum([...paymentEventKind.options, 'webhook.test']).optional(),
      paymentId: id('Id of a Test Payment.').optional(),
      ...paging,
    },
    request: (query) => ({ method: 'GET', path: '/webhook-deliveries', query }),
  }),
  tool({
    name: 'get_test_webhook_delivery',
    title: 'Read a Webhook delivery',
    description:
      'Reads one Webhook delivery in Test Mode with every attempt: the HTTP status, the response and any error. Read only.',
    effect: 'read',
    input: {
      deliveryId: id(
        'Id of a Webhook delivery, from list_test_webhook_deliveries.',
      ),
    },
    request: ({ deliveryId }) => ({
      method: 'GET',
      path: `/webhook-deliveries/${deliveryId}`,
    }),
  }),
];

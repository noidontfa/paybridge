/**
 * What the API-integration guide shows that depends on configuration or must
 * not drift: the public API URL, the Swagger link, and the code samples.
 *
 * The Console reaches the API only through its BFF and keeps that address on
 * the server (ADR 0004). A reader's own server calls the API directly, so the
 * guide needs the API's PUBLIC address, set in `NEXT_PUBLIC_PAYBRIDGE_API_URL`
 * (see `.env.example`). The Swagger page is linked from its own full URL,
 * `NEXT_PUBLIC_PAYBRIDGE_API_DOCS_URL`, because where the API serves it is the
 * API's setting, not something to guess. Unset, the guide assumes nothing:
 * samples use a placeholder and the Swagger link is replaced by guidance.
 */

/** The public API URL, as configured for this Console build; empty when not set. */
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_PAYBRIDGE_API_URL;

/** The full URL of the API's Swagger page, as configured; empty when not set. */
export const PUBLIC_API_DOCS_URL = process.env.NEXT_PUBLIC_PAYBRIDGE_API_DOCS_URL;

const PLACEHOLDER_API = 'https://YOUR_PAYBRIDGE_API';

function trimmed(url: string | undefined): string | null {
  const value = url?.trim().replace(/\/+$/, '');
  return value ? value : null;
}

/** The API's Swagger page, exactly as configured, or null when it is not set. */
export function swaggerUrl(docsUrl: string | undefined = PUBLIC_API_DOCS_URL): string | null {
  const value = docsUrl?.trim();
  return value ? value : null;
}

/** The API origin to put in samples: the configured one, else a placeholder. */
export function apiBase(apiUrl: string | undefined = PUBLIC_API_URL): string {
  return trimmed(apiUrl) ?? PLACEHOLDER_API;
}

/** `POST /api/payments` as curl and as Node. Field names are the API's (create-payment.schema.ts). */
export function createPaymentSamples(apiUrl: string | undefined = PUBLIC_API_URL): { curl: string; node: string } {
  const base = apiBase(apiUrl);
  const curl = `curl -X POST ${base}/api/payments \\
  -H "Authorization: Bearer $PAYBRIDGE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order-1001-create" \\
  -d '{
    "amount": "99000",
    "currency": "VND",
    "upstreamReference": "order-1001"
  }'`;
  const node = `const res = await fetch('${base}/api/payments', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.PAYBRIDGE_API_KEY}\`,
    'Content-Type': 'application/json',
    'Idempotency-Key': 'order-1001-create',
  },
  body: JSON.stringify({ amount: '99000', currency: 'VND', upstreamReference: 'order-1001' }),
});
if (!res.ok) throw new Error(\`PayBridge answered \${res.status}\`);
const payment = await res.json(); // { id, status: 'PENDING', amount, currency, upstreamReference, mode, expiresAt, createdAt }`;
  return { curl, node };
}

/** Starts a PaymentTransaction (an attempt) at the Test Gateway: `POST /api/payments/:id/attempts`. */
export function startAttemptSamples(apiUrl: string | undefined = PUBLIC_API_URL): { curl: string; node: string } {
  const base = apiBase(apiUrl);
  const curl = `curl -X POST ${base}/api/payments/$PAYMENT_ID/attempts \\
  -H "Authorization: Bearer $PAYBRIDGE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "gatewayId": "test", "returnUrl": "https://shop.example/result" }'`;
  const node = `const res = await fetch(\`${base}/api/payments/\${payment.id}/attempts\`, {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.PAYBRIDGE_API_KEY}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ gatewayId: 'test', returnUrl: 'https://shop.example/result' }),
});
const { attempt } = await res.json();
const next = attempt.nextAction; // { type: 'REDIRECT', url } for the Test Gateway`;
  return { curl, node };
}

/** Reads a Payment back: the source of truth for its status. */
export function readPaymentSample(apiUrl: string | undefined = PUBLIC_API_URL): string {
  const base = apiBase(apiUrl);
  return `curl ${base}/api/payments/$PAYMENT_ID \\
  -H "Authorization: Bearer $PAYBRIDGE_API_KEY"`;
}

/** A `GET /api/agent/…` as curl, sent with the Agent key. */
function agentGet(path: string, apiUrl: string | undefined): string {
  return `curl ${apiBase(apiUrl)}/api/agent/${path} \\
  -H "Authorization: Bearer $PAYBRIDGE_AGENT_KEY"`;
}

/** What an agent sends with its Agent key (ADR 0013), here to check the connection: `GET /api/agent/pricing-plans`. */
export function agentListPlansSample(apiUrl: string | undefined = PUBLIC_API_URL): string {
  return agentGet('pricing-plans', apiUrl);
}

/** What is set up in Test Mode and what is missing, as an agent asks for it: `GET /api/agent/setup-status`. */
export function agentSetupStatusSample(apiUrl: string | undefined = PUBLIC_API_URL): string {
  return agentGet('setup-status', apiUrl);
}

/** The Embedded Checkout snippet an agent asks for: `GET /api/agent/pricing-tables/:id/snippet`. */
export function agentSnippetSample(apiUrl: string | undefined = PUBLIC_API_URL): string {
  const base = apiBase(apiUrl);
  return `curl "${base}/api/agent/pricing-tables/$PRICING_TABLE_ID/snippet?publishableKeyId=$PUBLISHABLE_KEY_ID" \\
  -H "Authorization: Bearer $PAYBRIDGE_AGENT_KEY"`;
}

/** Chooses how a Test Gateway attempt ends: `POST /api/test-attempts/:attemptKey/outcome`. */
export function testOutcomeSample(apiUrl: string | undefined = PUBLIC_API_URL): string {
  const base = apiBase(apiUrl);
  return `curl -X POST ${base}/api/test-attempts/$ATTEMPT_KEY/outcome \\
  -H "Authorization: Bearer $PAYBRIDGE_TEST_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "outcome": "PAID" }'`;
}

/**
 * The Node function that checks a Webhook's `paybridge-signature`. Kept as one
 * string so the guide shows it and `api-guide.test.ts` runs it: what readers
 * copy is what is tested. It matches the sample shop's `signature.ts`.
 */
export const verifyFunctionSource = `function verifyWebhook(secret, header, rawBody, nowSeconds = Date.now() / 1000) {
  const parts = (header ?? '').split(',');
  const t = parts.find((p) => p.startsWith('t='))?.slice(2);
  if (!t || !/^\\d+$/.test(t)) return false;
  if (Math.abs(nowSeconds - Number(t)) > 5 * 60) return false; // replay protection
  const expected = createHmac('sha256', secret).update(\`\${t}.\${rawBody}\`).digest();
  return parts
    .filter((p) => p.startsWith('v1='))
    .some((p) => {
      const given = Buffer.from(p.slice(3), 'hex');
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
}`;

/** The verification function with its import, as the guide shows it. */
export const verifySample = `import { createHmac, timingSafeEqual } from 'node:crypto';

${verifyFunctionSource}`;

/** A Webhook receiver outline: raw body, verify, check Mode, dedupe, act on payment.succeeded. */
export const receiverSample = `// Express-style handler. \`req.body\` must be the RAW body (a Buffer or string),
// not parsed JSON: the signature covers the exact bytes PayBridge sent.
app.post('/webhooks', express.raw({ type: '*/*' }), async (req, res) => {
  const rawBody = req.body.toString('utf8');
  if (!verifyWebhook(process.env.WEBHOOK_SECRET, req.get('paybridge-signature'), rawBody)) {
    return res.sendStatus(400);
  }
  const event = JSON.parse(rawBody); // { id, type, createdAt, organizationId, mode, data }
  if (event.mode !== 'test') return res.sendStatus(400); // this server runs on a Test API Key
  if (await alreadyHandled(event.id)) return res.sendStatus(200); // a repeat: nothing more to do
  await markHandled(event.id);
  if (event.type === 'payment.succeeded') {
    await grantAccess(event.data.paymentId); // idempotent: safe to run twice
  }
  res.sendStatus(200);
});`;

/** A real-shaped `payment.succeeded` delivery (apps/api `apply-provider-outcome.ts`; Embedded Checkout adds `checkoutOrigin`). */
export const webhookExample = `{
  "id": "5b0f3c1e-2f0e-4d6a-9d49-0c0f6a8d1c11",
  "type": "payment.succeeded",
  "createdAt": "2026-12-02T09:15:42.000Z",
  "organizationId": "…",
  "mode": "test",
  "data": {
    "paymentId": "9f2c0d3e-6c57-4a8b-8d1b-2f4e0a7b5c10",
    "upstreamReference": "order-1001",
    "amount": "99000",
    "currency": "VND",
    "status": "SUCCEEDED",
    "expiresAt": "2026-12-02T09:45:00.000Z",
    "attemptId": "…",
    "gatewayId": "test"
  }
}`;

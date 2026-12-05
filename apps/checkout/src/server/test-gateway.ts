import { cn } from '@paybridge/ui/cn';
import { badgeVariants } from '@paybridge/ui/components/badge';
import { buttonVariants } from '@paybridge/ui/components/button';
import { html, respond } from './responses';

// The Test Gateway's simulator page (ADR 0012): where the Test Gateway sends
// the Customer instead of a real PaymentGateway. Whoever is testing chooses
// how the attempt ends; the API records it and receives the signed Callback.
// Rendered here, on the server, with plain forms: the page runs no script and
// calls the API only from this server. It has the design system's look without
// its React components: their classes on plain HTML, styled by a stylesheet of
// its own (src/test-gateway/) that follows the device's light or dark setting.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FORM_BYTES = 1024;

/** What `GET /api/test-gateway/attempts/:attemptKey` answers. */
interface TestAttempt {
  readonly attemptKey: string;
  readonly amount: string;
  readonly currency: string;
  readonly status: string;
  readonly open: boolean;
  readonly returnUrl: string | null;
}

const OUTCOMES = [
  { value: 'PAID', label: 'Paid', hint: 'The Customer paid the full Amount.', open: true },
  { value: 'DECLINED', label: 'Declined', hint: 'The gateway declined the payment.', open: true },
  { value: 'PENDING', label: 'Left pending', hint: 'The gateway has no answer yet.', open: true },
  {
    value: 'PAID_DIFFERENT_AMOUNT',
    label: 'Paid a different Amount',
    hint: 'Opens an amount-mismatch Review.',
    open: true,
  },
  {
    value: 'PAID_LATE',
    label: 'Paid late',
    hint: 'The money arrived after the attempt closed: a Late Success.',
    open: false,
  },
] as const;

/**
 * The simulator page's policy: no script, top level only, forms post to itself,
 * and from this app alone its stylesheet and font.
 */
export function testGatewayPagePolicy(): string {
  return [
    `default-src 'none'`,
    `script-src 'none'`,
    `style-src 'self' 'unsafe-inline'`,
    `font-src 'self'`,
    `frame-ancestors 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
  ].join('; ');
}

export interface TestGatewayDeps {
  /** The API's base URL as this server reaches it. */
  readonly apiUrl: string;
}

/** Serves `GET` (the page) and `POST` (an outcome) at `/test-gateway/<Attempt Key>`. */
export async function handleTestGateway(request: Request, deps: TestGatewayDeps): Promise<Response> {
  // An Attempt Key needs no decoding; anything encoded is not one.
  const attemptKey = new URL(request.url).pathname.split('/')[2] ?? '';
  try {
    return await simulate(request, attemptKey, deps);
  } catch {
    return respond(500, 'text/plain', 'Internal error');
  }
}

async function simulate(request: Request, attemptKey: string, deps: TestGatewayDeps): Promise<Response> {
  if (!UUID.test(attemptKey)) return page(404, notFound());
  const api = new URL(`/api/test-gateway/attempts/${attemptKey}`, deps.apiUrl);

  const read = await callApi(api, { method: 'GET' });
  if (read.status === 404) return page(404, notFound());
  if (read.status !== 200) return page(502, unavailable());
  const attempt = read.body as TestAttempt;

  if (request.method !== 'POST') return page(200, simulator(attempt));

  const form = new URLSearchParams(await readBody(request));
  const outcome = form.get('outcome') ?? '';
  const amount = form.get('amount')?.trim();
  const chosen = await callApi(new URL(`${api.pathname}/outcome`, deps.apiUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ outcome, ...(amount ? { amount } : {}) }),
  });
  if (chosen.status >= 200 && chosen.status < 300) {
    if (attempt.returnUrl && /^https?:\/\//.test(attempt.returnUrl)) {
      return new Response(null, {
        status: 303,
        headers: { Location: attempt.returnUrl, 'Cache-Control': 'no-store' },
      });
    }
    return page(200, done());
  }
  const message =
    typeof (chosen.body as { message?: unknown })?.message === 'string'
      ? (chosen.body as { message: string }).message
      : 'The outcome could not be recorded. Try again.';
  return page(chosen.status >= 500 ? 502 : chosen.status, simulator(attempt, message));
}

async function callApi(url: URL, init: RequestInit): Promise<{ status: number; body: unknown }> {
  try {
    const res = await fetch(url, init);
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: res.status, body };
  } catch {
    return { status: 503, body: null };
  }
}

/** The posted form, read no further than the size limit. */
async function readBody(request: Request): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done: ended, value } = await reader.read();
    if (ended) break;
    size += value.length;
    if (size > MAX_FORM_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function formatAmount(amount: string, currency: string): string {
  const [whole = '0'] = amount.split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${currency}`;
}

// The classes of the design system's Button and Badge. Its Card and Input
// (packages/ui) offer none apart from their components: these look like them.
const BUTTON = cn(buttonVariants(), 'w-full cursor-pointer');
const BADGE = cn(badgeVariants(), 'bg-test text-test-foreground');
const CARD = 'flex flex-col gap-4 rounded-xl bg-card p-5 text-sm text-card-foreground shadow-xs ring-1 ring-border';
const INPUT =
  'h-control w-full min-w-0 rounded-lg border border-input bg-background px-3 py-1 text-base transition-colors hover:border-foreground placeholder:text-muted-foreground md:text-sm';

function simulator(attempt: TestAttempt, error?: string): string {
  const offered = OUTCOMES.filter((o) => o.open === attempt.open);
  const buttons = offered
    .map((o) => {
      const amountField =
        o.value === 'PAID_DIFFERENT_AMOUNT'
          ? `<label class="grid gap-1.5 font-medium">Amount paid <input class="${INPUT}" name="amount" inputmode="numeric" pattern="\\d+" placeholder="${escape(attempt.amount.split('.')[0] ?? '')}"></label>`
          : '';
      return `<form method="post" class="grid gap-2">
<input type="hidden" name="outcome" value="${o.value}">${amountField}
<button type="submit" class="${BUTTON}" data-testid="outcome-${o.value}">${escape(o.label)}</button>
<p class="text-xs text-muted-foreground">${escape(o.hint)}</p>
</form>`;
    })
    .join('\n');
  return `<p class="${BADGE}">Test data: no money moves</p>
<p class="text-muted-foreground">Choose how this payment ends.</p>
<p class="text-2xl font-semibold tabular-nums" data-testid="amount">${escape(formatAmount(attempt.amount, attempt.currency))}</p>
${attempt.open ? '' : notice(`This attempt is closed (${escape(attempt.status)}). It can still be paid late.`)}
${error ? `<p class="rounded-lg border border-destructive bg-destructive-subtle p-3 text-destructive" role="alert">${escape(error)}</p>` : ''}
${buttons}`;
}

/** A message in a box. It is HTML: whatever is not written here must be escaped. */
function notice(markup: string): string {
  return `<p class="rounded-lg border bg-muted p-3">${markup}</p>`;
}

function notFound(): string {
  return notice('No Test Gateway payment has this link.');
}

function unavailable(): string {
  return notice('The Test Gateway is unavailable. Try again later.');
}

function done(): string {
  return notice('The outcome was recorded. You can close this page.');
}

/** A whole page: one card, holding the heading and then `content`. */
function page(status: number, content: string): Response {
  const document = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>PayBridge Test Gateway</title>
<link rel="stylesheet" href="/assets/test-gateway/page.css">
</head>
<body><main class="mx-auto w-full max-w-md px-4 py-6"><div class="${CARD}">
<h1 class="font-heading text-lg font-semibold">Test Gateway</h1>
${content}
</div></main></body>
</html>`;
  return html(status, document, testGatewayPagePolicy());
}

function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

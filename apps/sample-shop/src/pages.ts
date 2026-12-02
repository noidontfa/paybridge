import type { ShopConfig } from './config.js';

// Server-rendered HTML. Nothing here may contain the API Key or the Webhook
// signing secret: everything in a page is readable by anyone.

/** The pretend Customer's Customer Reference. A real shop uses its own signed-in user's id. */
export const CUSTOMER_REFERENCE = 'demo-user-1';

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
  body { font-family: system-ui, sans-serif; max-width: 960px; margin: 0 auto; padding: 16px; color: #1f2328; background: #fff; }
  header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #d0d7de; margin-bottom: 24px; }
  .snippet { border: 2px dashed #0969da; border-radius: 8px; padding: 16px; }
  .snippet > .label { font: 12px ui-monospace, monospace; color: #0969da; margin: 0 0 12px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 4px 8px; border-bottom: 1px solid #d0d7de; font-size: 14px; }
  .truth { background: #ddf4ff; border-radius: 8px; padding: 12px 16px; }
  .unlocked { color: #1a7f37; font-weight: 600; }
  .muted { color: #59636e; }
`;

function layout(title: string, body: string, script = ''): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${STYLE}</style>
${script}
</head>
<body>
<header><h1><a href="/">Sample shop</a></h1><p>Signed in as ${escape(CUSTOMER_REFERENCE)}</p></header>
${body}
</body>
</html>`;
}

/** The shop page: the pasted snippet and nothing else of PayBridge's. */
export function shopPage(config: ShopConfig): string {
  const resultUrl = `${config.shopUrl}/result`;
  const attrs: [string, string][] = [
    ['src', `${config.checkoutUrl}/v1/paybridge.js`],
    ['data-key', config.publishableKey],
    ['data-table', config.pricingTableId],
    ['data-customer-ref', CUSTOMER_REFERENCE],
    ['data-success-url', resultUrl],
    ['data-cancel-url', resultUrl],
    ['data-on-success', 'onPaid'],
    ['data-on-cancel', 'onCancelled'],
  ];
  const tag = attrs.map(([k, v]) => `  ${k}="${escape(v)}"`).join('\n');
  return layout(
    'Sample shop',
    `<h2>Pricing</h2>
<section class="snippet">
<p class="label">PayBridge snippet: paste this into your page</p>
<!-- PayBridge snippet: start -->
<script>
  // Gateways that pay inside the checkout (QR, Stripe) do not redirect: the
  // callbacks bring the Customer to the result page instead. They only move
  // the page; the shop's server decides what was paid (Webhooks).
  function toResult(detail) {
    if (detail && detail.paymentId) {
      window.location.href = '/result?paymentId=' + encodeURIComponent(detail.paymentId);
    }
  }
  window.onPaid = toResult;
  window.onCancelled = toResult;
</script>
<script
${tag}
></script>
<!-- PayBridge snippet: end -->
</section>`,
  );
}

/** Shown when the result page has no Payment to look up. */
export function noPaymentPage(): string {
  return layout(
    'No Payment',
    `<h2>No Payment to show</h2>
<p>This page needs the <code>paymentId</code> of one of this shop's Payments. <a href="/">Back to the shop</a>.</p>`,
  );
}

/**
 * The result page. It polls `/api/result` (the shop's own server) and draws
 * what comes back, so Webhooks that arrive after the Customer show up by
 * themselves.
 */
export function resultPage(paymentId: string): string {
  const script = `<script>
  const PAYMENT_ID = ${JSON.stringify(paymentId).replace(/</g, '\\u003c')};
  // The Webhook that announces each final status. It can arrive after the
  // status is already final (deliveries are asynchronous and may be retried),
  // so polling goes on until it is here, or for a minute at most.
  const FINAL_KIND = { SUCCEEDED: 'payment.succeeded', CANCELLED: 'payment.cancelled', EXPIRED: 'payment.expired' };
  const FINAL = Object.keys(FINAL_KIND);
  // A Payment can stay open for a long time (a declined attempt leaves it
  // PENDING until it expires), so the page stops checking after a while.
  const GIVE_UP_AFTER_MS = 5 * 60 * 1000;
  const startedAt = Date.now();
  let finalSince = null;

  function cell(text) { const td = document.createElement('td'); td.textContent = text; return td; }

  function draw(result) {
    const p = result.payment;
    document.getElementById('payment-status').textContent = p.status;
    document.getElementById('payment-amount').textContent = Number(p.amount).toLocaleString('en') + ' ' + p.currency;
    const rows = document.getElementById('webhooks');
    rows.replaceChildren(...result.webhooks.map((w) => {
      const tr = document.createElement('tr');
      tr.dataset.testid = 'webhook';
      const verified = cell(w.verified ? 'verified' : 'NOT verified');
      verified.dataset.testid = 'webhook-verified';
      tr.append(cell(w.kind), cell(w.eventId), cell(new Date(w.receivedAt).toLocaleTimeString()), verified,
        cell(w.duplicate ? 'duplicate (ignored)' : ''));
      return tr;
    }));
    document.getElementById('no-webhooks').hidden = result.webhooks.length > 0;
    const unlock = document.getElementById('unlock');
    unlock.textContent = result.unlock ? 'Plan unlocked for ' + result.unlock.customerReference : 'Nothing unlocked';
    unlock.className = result.unlock ? 'unlocked' : 'muted';
    document.getElementById('unlock-plan').textContent = result.unlock ? '(' + result.unlock.pricingPlanName + ')' : '';
    const refused = document.getElementById('refused');
    refused.replaceChildren(...result.refused.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.testid = 'refused';
      tr.append(cell(new Date(r.receivedAt).toLocaleTimeString()), cell(r.reason));
      return tr;
    }));
    document.getElementById('no-refused').hidden = result.refused.length > 0;
  }

  function done(result) {
    const status = result.payment.status;
    if (!FINAL.includes(status)) return false;
    finalSince = finalSince || Date.now();
    const announced = result.webhooks.some((w) => w.kind === FINAL_KIND[status]);
    return announced || Date.now() - finalSince > 60000;
  }

  async function poll() {
    try {
      const res = await fetch('/api/result?paymentId=' + encodeURIComponent(PAYMENT_ID));
      if (res.ok) {
        const result = await res.json();
        draw(result);
        if (done(result)) { document.getElementById('polling').hidden = true; return; }
      }
    } catch (e) { /* try again on the next tick */ }
    if (Date.now() - startedAt > GIVE_UP_AFTER_MS) {
      document.getElementById('polling').textContent =
        'Stopped checking after 5 minutes. Reload the page to check again.';
      return;
    }
    setTimeout(poll, 2000);
  }
  document.addEventListener('DOMContentLoaded', poll);
</script>`;
  return layout(
    'Payment result',
    `<h2>Payment result</h2>
<p class="muted">Payment <code>${escape(paymentId)}</code></p>
<section class="truth">
  <h3>Source of truth: the Payment, read by this shop's server with its API Key</h3>
  <p>Status: <strong data-testid="payment-status" id="payment-status">…</strong>
     · Amount: <span id="payment-amount">…</span></p>
</section>
<h3>Access</h3>
<p><span data-testid="unlock" id="unlock" class="muted">…</span> <span id="unlock-plan"></span></p>
<p class="muted">Granted only when a verified <code>payment.succeeded</code> Webhook arrives, never from the redirect to this page.</p>
<h3>Webhooks received for this Payment</h3>
<table>
  <thead><tr><th>Kind</th><th>Event id</th><th>Received</th><th>Signature</th><th>Duplicate</th></tr></thead>
  <tbody id="webhooks"></tbody>
</table>
<p id="no-webhooks" class="muted">None yet.</p>
<h3>Refused deliveries</h3>
<p class="muted">Deliveries to this shop whose signature or Mode did not check out, for any Payment. Nothing in them is trusted, so they are not tied to this one.</p>
<table>
  <thead><tr><th>Received</th><th>Why refused</th></tr></thead>
  <tbody id="refused"></tbody>
</table>
<p id="no-refused" class="muted">None.</p>
<p id="polling" class="muted">Checking again every 2 seconds…</p>
<p><a href="/">Back to the shop</a></p>`,
    script,
  );
}

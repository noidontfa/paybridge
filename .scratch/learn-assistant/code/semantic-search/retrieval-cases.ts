import type { RetrievalCase } from './retrieval-eval.js';

/**
 * Retrieval cases over the Console docs (sections as split on 2026-12-10).
 * `relevant` lists every section that answers the query. Paraphrases avoid the
 * docs' own words on purpose: that is what semantic search is for.
 */
export const RETRIEVAL_CASES: RetrievalCase[] = [
  { id: 'e-01', kind: 'exact-term', query: 'paybridge-signature header', relevant: ['api-integration#verify-a-webhook', 'quickstart#5-see-the-result'] },
  { id: 'e-02', kind: 'exact-term', query: 'Publishable Key', relevant: ['reference-settings#publishable-keys'] },
  { id: 'e-03', kind: 'exact-term', query: 'Gateway Connection Stripe', relevant: ['reference-settings#gateway-connections', 'overview#what-you-set-up'] },
  { id: 'e-04', kind: 'exact-term', query: 'Agent key MCP server', relevant: ['ai-agents#connect-an-agent', 'ai-agents#run-the-mcp-server', 'quickstart#let-an-ai-agent-set-it-up'] },

  { id: 'p-01', kind: 'paraphrase', query: 'how can my server tell a webhook really came from PayBridge', relevant: ['api-integration#verify-a-webhook', 'quickstart#5-see-the-result'] },
  { id: 'p-02', kind: 'paraphrase', query: 'can I give money back to a buyer', relevant: ['refunds#intro', 'refunds#until-then'] },
  { id: 'p-03', kind: 'paraphrase', query: 'what should I check before accepting real money', relevant: ['go-live#before-you-flip-the-switch', 'go-live#intro'] },
  { id: 'p-04', kind: 'paraphrase', query: 'who is allowed to bring colleagues into the console', relevant: ['roles#inviting-people', 'reference-settings#invitations', 'roles#what-each-role-can-do'] },
  { id: 'p-05', kind: 'paraphrase', query: 'the shopper paid less than the order total', relevant: ['reference-exceptions#why-a-review-opens', 'concepts#exceptions'] },

  { id: 'v-01', kind: 'vietnamese', query: 'xác thực chữ ký webhook', relevant: ['api-integration#verify-a-webhook', 'quickstart#5-see-the-result'] },
  { id: 'v-02', kind: 'vietnamese', query: 'hoàn tiền cho khách hàng', relevant: ['refunds#intro', 'refunds#until-then'] },
  { id: 'v-03', kind: 'vietnamese', query: 'cần kiểm tra gì trước khi nhận tiền thật', relevant: ['go-live#before-you-flip-the-switch', 'go-live#intro', 'go-live#what-does-not-carry-over'] },
  { id: 'v-04', kind: 'vietnamese', query: 'ai được phép mời người dùng mới', relevant: ['roles#inviting-people', 'reference-settings#invitations', 'roles#what-each-role-can-do'] },

  { id: 'n-01', kind: 'enum', query: 'AMOUNT_MISMATCH', relevant: ['reference-exceptions#why-a-review-opens', 'concepts#exceptions'] },
  { id: 'n-02', kind: 'enum', query: 'LATE_SUCCESS_ON_CLOSED_PAYMENT', relevant: ['reference-exceptions#why-a-review-opens', 'concepts#exceptions'] },
  { id: 'n-03', kind: 'enum', query: 'REQUIRES_REVIEW', relevant: ['reference-exceptions#intro', 'reference-exceptions#why-a-review-opens', 'concepts#exceptions'] },
];

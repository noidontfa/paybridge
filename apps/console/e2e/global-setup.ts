/**
 * `next dev` compiles each route on its first request. With parallel workers
 * the first requests race with compilation and exceed the test timeout, so the
 * routes are requested once, one after the other, before any test runs. A
 * route that answers 5xx or never answers fails the run here, with its path.
 */
const ROUTES = [
  '/',
  '/payments',
  '/payments/warm-up',
  '/exceptions',
  '/gateways',
  '/gateways/stripe',
  '/callbacks',
  '/callbacks/warm-up',
  '/events',
  '/events/warm-up',
  '/audit-log',
  '/settings',
  '/docs',
  '/docs/quickstart',
  '/docs/go-live',
  '/docs/api-integration',
  '/docs/reference/payments',
  '/docs/reference/checkout',
  '/docs/reference/settings',
  '/docs/reference/exceptions',
  '/docs/reference/gateways',
  '/docs/reference/callbacks',
  '/docs/reference/webhook-deliveries',
  '/docs/reference/events',
  '/docs/reference/audit-log',
  '/docs/roles',
  '/docs/platform',
  '/docs/refunds',
  '/docs/concepts',
  '/pricing-plans',
  '/pricing-plans/new',
  '/pricing-plans/warm-up',
  '/pricing-plans/warm-up/edit',
  '/webhooks/deliveries',
  '/webhooks/deliveries/warm-up',
  '/pricing-tables',
  '/pricing-tables/new',
  '/pricing-tables/warm-up',
  '/pricing-tables/warm-up/edit',
  '/settings/webhook-endpoints',
  '/settings/publishable-keys',
  '/settings/api-keys',
  '/platform/organizations',
  // The BFF route handler and the mock API behind it.
  '/api/bff/internal/reviews/summary',
  '/api/bff/internal/gateways',
];

export default async function globalSetup(config: { projects: { use: { baseURL?: string } }[] }) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error('global-setup: no baseURL configured');
  for (const route of ROUTES) {
    const response = await fetch(new URL(route, baseURL), { signal: AbortSignal.timeout(90_000) });
    if (response.status >= 500) throw new Error(`global-setup: warming ${route} answered ${response.status}`);
    await response.arrayBuffer();
  }
}

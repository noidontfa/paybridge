/**
 * MSW handlers: the mocked API. One handler set over one `MockStore`, used by
 * the BFF in mock mode and by screen tests (with `baseUrl` pointed at the BFF
 * prefix, because the BFF preserves paths).
 *
 * Extension point: add a handler to the array in `createHandlers`. Answer
 * success with `HttpResponse.json(...)` and failure with `apiError(...)` so
 * every error has the API's envelope.
 */
import { getResponse, http, HttpResponse, type HttpHandler } from 'msw';
import { API_DEFAULT_MODE, MODE_HEADER, parseMode, type Mode } from '@/features/mode/utils/mode';
import { apiKeysHandlers } from './api-keys';
import { eventsAuditHandlers } from './events-audit';
import { callbacksHandlers } from './callbacks';
import { gatewayConnectionsHandlers } from './gateway-connections';
import { gatewaysHandlers } from './gateways';
import { invitationsHandlers } from './invitations';
import { paymentsListHandlers } from './payments-list';
import { reviewHandlers } from './reviews';
import { reviewResolutionHandlers } from './review-resolution';
import { platformHandlers } from './platform';
import { pricingPlansHandlers } from './pricing-plans';
import { pricingTablesHandlers } from './pricing-tables';
import { publishableKeysHandlers } from './publishable-keys';
import { usersHandlers } from './users';
import { webhookDeliveriesHandlers } from './webhook-deliveries';
import { webhookEndpointsHandlers } from './webhook-endpoints';
import { OVERVIEW_RANGES } from '@/features/overview/utils/overview-range';
import { computeOverview } from './overview';
import type { MockStore } from './store';

export interface HandlerOptions {
  /** Where the API is, or the BFF prefix (with a wildcard origin) for a screen test. */
  baseUrl: string;
  store: MockStore;
  /**
   * Set when `store` is the Test store: where "Copy to Live" writes. Without
   * it the store is Live, and copying to Live is refused as the API does.
   */
  liveStore?: MockStore;
}

/** The API's error envelope (apps/api AllExceptionsFilter). */
export function apiError(
  request: Request,
  init: { status: number; error: string; code?: string; message: string; details?: unknown },
  now: Date,
) {
  const url = new URL(request.url);
  return HttpResponse.json(
    {
      statusCode: init.status,
      error: init.error,
      message: init.message,
      ...(init.code && { code: init.code }),
      ...(init.details !== undefined && { details: init.details }),
      path: url.pathname + url.search,
      method: request.method,
      timestamp: now.toISOString(),
      requestId: 'mock-request',
    },
    { status: init.status },
  );
}

/** Records that belong to the Organization or the platform, not to a Mode: always the Live store's. */
const ORGANIZATION_WIDE_PATHS = ['/internal/users', '/internal/invitations', '/internal/organizations', '/internal/super-admins'];

export interface ModeHandlerOptions {
  baseUrl: string;
  /** One store per Mode, as the API keeps one data set per Mode (ADR 0011). */
  stores: Record<Mode, MockStore>;
}

/**
 * The mocked API for mock mode: the same handlers over one store per Mode,
 * chosen by the BFF's `X-Mode` header like the real API (missing or unknown
 * means Live).
 */
export function createModeHandlers({ baseUrl, stores }: ModeHandlerOptions): HttpHandler[] {
  const perMode: Record<Mode, HttpHandler[]> = {
    live: createHandlers({ baseUrl, store: stores.live }),
    test: createHandlers({ baseUrl, store: stores.test, liveStore: stores.live }),
  };
  const base = baseUrl.replace(/\/$/, '');
  return [
    http.all(`${base}/*`, ({ request }) => {
      const { pathname } = new URL(request.url);
      const shared = ORGANIZATION_WIDE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
      const mode = shared ? 'live' : (parseMode(request.headers.get(MODE_HEADER)?.toLowerCase()) ?? API_DEFAULT_MODE);
      return getResponse(perMode[mode], request);
    }),
  ];
}

export function createHandlers({ baseUrl, store, liveStore }: HandlerOptions): HttpHandler[] {
  const base = baseUrl.replace(/\/$/, '');
  return [
    ...paymentsListHandlers(base, store, (request, message) =>
      apiError(request, { status: 400, error: 'Bad Request', code: 'VALIDATION_FAILED', message }, store.now),
    ),
    ...eventsAuditHandlers(
      base,
      store,
      (request, message) =>
        apiError(request, { status: 400, error: 'Bad Request', code: 'VALIDATION_FAILED', message }, store.now),
      (request, code, message) => apiError(request, { status: 404, error: 'Not Found', code, message }, store.now),
    ),
    ...reviewHandlers(base, store, (request, message) =>
      apiError(request, { status: 400, error: 'Bad Request', code: 'VALIDATION_FAILED', message }, store.now),
    ),
    ...reviewResolutionHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...callbacksHandlers(
      base,
      store,
      (request, message) =>
        apiError(request, { status: 400, error: 'Bad Request', code: 'VALIDATION_FAILED', message }, store.now),
      (request, message) =>
        apiError(request, { status: 404, error: 'Not Found', code: 'CALLBACK_NOT_FOUND', message }, store.now),
    ),
    ...platformHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...apiKeysHandlers(base, store, (request, init) => apiError(request, init, store.now), liveStore ? 'test' : 'live'),
    ...pricingPlansHandlers(base, store, (request, init) => apiError(request, init, store.now), liveStore),
    ...pricingTablesHandlers(base, store, (request, init) => apiError(request, init, store.now), liveStore),
    ...publishableKeysHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...usersHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...invitationsHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...gatewayConnectionsHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    // Before the endpoints' handlers, whose `:id/:action` would take `:id/test`.
    ...webhookDeliveriesHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...webhookEndpointsHandlers(base, store, (request, init) => apiError(request, init, store.now)),
    ...gatewaysHandlers(base, store, (request, message) =>
      apiError(request, { status: 404, error: 'Not Found', code: 'GATEWAY_NOT_FOUND', message }, store.now),
    ),
    http.get(`${base}/internal/overview`, ({ request }) => {
      const range = new URL(request.url).searchParams.get('range');
      const valid = OVERVIEW_RANGES.find((r) => r === range);
      if (!valid) {
        return apiError(
          request,
          { status: 400, error: 'Bad Request', code: 'INVALID_RANGE', message: `range must be one of ${OVERVIEW_RANGES.join(', ')}` },
          store.now,
        );
      }
      return HttpResponse.json(computeOverview(store, valid));
    }),
    http.get(`${base}/internal/payments/:id`, ({ request, params }) => {
      const id = String(params.id);
      const payment = store.getOperatorPayment(id);
      if (!payment) {
        return apiError(
          request,
          { status: 404, error: 'Not Found', code: 'PAYMENT_NOT_FOUND', message: `Payment ${id} was not found` },
          store.now,
        );
      }
      return HttpResponse.json(payment);
    }),
  ];
}

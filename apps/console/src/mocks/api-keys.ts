/** The mocked API Keys endpoints: create returns the key once, list never does. Agent keys exist in Test only. */
import { http, HttpResponse, type HttpHandler } from 'msw';
import type { ApiKey } from '@/features/api-keys/api';
import type { Mode } from '@/features/mode/utils/mode';
import type { MockStore } from './store';

const AGENT_KEY_PERMISSIONS = [
  'pricing:view',
  'pricing:manage',
  'publishable-keys:manage',
  'webhook-endpoints:manage',
  'payments:view',
  'webhook-deliveries:view',
  'test-gateway:view',
];
const MOCK_CREATOR = { userId: 'mock-user', role: 'ORGANIZATION_ADMIN', name: 'Mock Admin', label: 'Mock Admin' };
const AGENT_KEY_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;

export function apiKeysHandlers(
  base: string,
  store: MockStore,
  error: (request: Request, init: { status: number; error: string; code: string; message: string }) => Response,
  mode: Mode,
): HttpHandler[] {
  return [
    http.get(`${base}/internal/api-keys/agent-permissions`, () => HttpResponse.json({ permissions: AGENT_KEY_PERMISSIONS })),
    http.get(`${base}/internal/api-keys`, () =>
      HttpResponse.json({ items: [...store.apiKeys].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) }),
    ),
    http.post(`${base}/internal/api-keys`, async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as { label?: unknown; kind?: unknown };
      const label = typeof body.label === 'string' ? body.label.trim() : '';
      if (!label || label.length > 100) {
        return error(request, {
          status: 400,
          error: 'Bad Request',
          code: 'INVALID_API_KEY_LABEL',
          message: 'An API Key needs a label of 1 to 100 characters',
        });
      }
      const kind = body.kind === 'AGENT' ? 'AGENT' : 'PAYMENTS';
      if (kind === 'AGENT' && mode !== 'test') {
        return error(request, {
          status: 422,
          error: 'Unprocessable Entity',
          code: 'AGENT_KEY_TEST_MODE_ONLY',
          message: 'An Agent key can be created only in Test Mode',
        });
      }
      const secret = `pb_${mode}_${Math.random().toString(36).slice(2).padEnd(24, 'x')}`;
      const now = store.clock();
      const created: ApiKey = {
        id: `key-${store.apiKeys.length + 1}`,
        label,
        kind,
        prefix: secret.slice(0, 16),
        createdBy: MOCK_CREATOR,
        createdAt: now.toISOString(),
        expiresAt: kind === 'AGENT' ? new Date(now.getTime() + AGENT_KEY_LIFETIME_MS).toISOString() : null,
        lastUsedAt: null,
        revokedAt: null,
      };
      store.apiKeys.push(created);
      return HttpResponse.json({ ...created, key: secret }, { status: 201 });
    }),
    http.post(`${base}/internal/api-keys/:id/revoke`, ({ request, params }) => {
      const found = store.apiKeys.find((k) => k.id === String(params.id));
      if (!found) {
        return error(request, { status: 404, error: 'Not Found', code: 'API_KEY_NOT_FOUND', message: 'API Key not found' });
      }
      found.revokedAt ??= store.clock().toISOString();
      return HttpResponse.json({ revoked: true });
    }),
  ];
}

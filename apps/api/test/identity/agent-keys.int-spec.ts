import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { IdentityClock } from '../../src/identity/domain/services/clock.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 02: Agent-kind API Keys (ADR 0013), over HTTP on real
// PostgreSQL. An Organization Admin creates, lists and revokes them in Test
// Mode; no existing route accepts one.

/** The real time, unless a test pins it. */
let pinned: Date | null = null;
const prisma = createTestPrismaClient();
let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdentityClock)
    .useValue({ now: () => pinned ?? new Date() })
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  pinned = null;
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
});

type Role = 'ORGANIZATION_ADMIN' | 'OPERATOR' | 'SUPER_ADMIN';
const signedIn = (role: Role = 'ORGANIZATION_ADMIN', organizationId?: string) =>
  signedInHttp(app, prisma, { role, organizationId });

const inTest = (call: request.Test) => call.set('X-Mode', 'test');

const postAgentKey = (http: SignedInHttp, label = 'Cursor agent') =>
  inTest(http.post('/internal/api-keys')).send({ label, kind: 'AGENT' });

async function createAgentKey(http: SignedInHttp, label?: string) {
  const res = await postAgentKey(http, label).expect(201);
  return res.body as { id: string; key: string; expiresAt: string };
}

const listTestKeys = async (http: SignedInHttp) =>
  (await inTest(http.get('/internal/api-keys')).expect(200)).body.items as {
    id: string;
    [field: string]: unknown;
  }[];

describe('creating an Agent key', () => {
  it('returns the full key once, with the Test prefix, and stores its kind and creator', async () => {
    const http = await signedIn();

    const res = await postAgentKey(http).expect(201);

    expect(res.body.key).toMatch(/^pb_test_[A-Za-z0-9_-]{32,}$/);
    expect(res.body.kind).toBe('AGENT');
    const row = await prisma.apiKey.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(row).toMatchObject({
      kind: 'AGENT',
      mode: 'TEST',
      createdByUserId: http.user.id,
      createdByRole: 'ORGANIZATION_ADMIN',
      createdByName: 'Test ORGANIZATION_ADMIN',
    });
  });

  it('lists only the label, kind, creator, times and prefix afterwards', async () => {
    const http = await signedIn();
    const created = await createAgentKey(http);

    const items = await listTestKeys(http);

    expect(items).toEqual([
      {
        id: created.id,
        label: 'Cursor agent',
        kind: 'AGENT',
        prefix: created.key.slice(0, 16),
        createdBy: {
          userId: http.user.id,
          role: 'ORGANIZATION_ADMIN',
          name: 'Test ORGANIZATION_ADMIN',
          label: 'Test ORGANIZATION_ADMIN',
        },
        createdAt: expect.any(String),
        lastUsedAt: null,
        expiresAt: created.expiresAt,
        revokedAt: null,
      },
    ]);
  });

  it('shows a Super Admin creator as the platform, never by name', async () => {
    const orgId = await createOrganization(prisma);
    const superAdmin = await signedIn('SUPER_ADMIN');
    await postAgentKey(superAdmin).set('X-Organization-Id', orgId).expect(201);

    const [item] = await listTestKeys(
      await signedIn('ORGANIZATION_ADMIN', orgId),
    );

    expect(item!.createdBy).toMatchObject({
      label: 'Super Admin (PayBridge)',
    });
  });

  it('expires 90 days after it is created', async () => {
    const http = await signedIn();
    pinned = new Date();

    const created = await createAgentKey(http);

    const row = await prisma.apiKey.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(row.createdAt).toEqual(pinned);
    expect(row.expiresAt!.getTime() - pinned.getTime()).toBe(
      90 * 24 * 60 * 60 * 1000,
    );
    expect(created.expiresAt).toBe(row.expiresAt!.toISOString());
  });

  it.each([
    ['no Mode header', undefined],
    ['X-Mode live', 'live'],
  ])('is refused in Live (%s), and nothing is stored', async (_name, mode) => {
    const http = await signedIn();
    const call = http.post('/internal/api-keys');
    if (mode) void call.set('X-Mode', mode);

    const res = await call
      .send({ label: 'x', kind: 'AGENT', mode: 'TEST' })
      .expect(422);

    expect(res.body.code).toBe('AGENT_KEY_TEST_MODE_ONLY');
    expect(await prisma.apiKey.count()).toBe(0);
  });

  it('rejects an unknown kind', async () => {
    const http = await signedIn();
    await inTest(http.post('/internal/api-keys'))
      .send({ label: 'x', kind: 'ADMIN' })
      .expect(400);
  });

  it('is refused for an Operator, who cannot revoke one either', async () => {
    const orgId = await createOrganization(prisma);
    const { id } = await createAgentKey(
      await signedIn('ORGANIZATION_ADMIN', orgId),
    );
    const operator = await signedIn('OPERATOR', orgId);

    await postAgentKey(operator).expect(403);
    await inTest(operator.post(`/internal/api-keys/${id}/revoke`)).expect(403);

    const row = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
    expect(row.revokedAt).toBeNull();
    expect(await prisma.apiKey.count()).toBe(1);
  });
});

describe('revoking an Agent key', () => {
  it('is possible for an Organization Admin', async () => {
    const http = await signedIn();
    const { id } = await createAgentKey(http);

    await inTest(http.post(`/internal/api-keys/${id}/revoke`)).expect(200);

    const [item] = await listTestKeys(http);
    expect(item!.revokedAt).not.toBeNull();
  });
});

describe('the Agent key Permission list', () => {
  const path = '/internal/api-keys/agent-permissions';

  it('is the fixed list PayBridge defines', async () => {
    const res = await (await signedIn()).get(path).expect(200);

    expect([...(res.body.permissions as string[])].sort()).toEqual([
      'payments:view',
      'pricing:manage',
      'pricing:view',
      'publishable-keys:manage',
      'test-gateway:view',
      'webhook-deliveries:view',
      'webhook-endpoints:manage',
    ]);
  });

  it('is refused for an Operator', async () => {
    await (await signedIn('OPERATOR')).get(path).expect(403);
  });
});

describe('a Payments key', () => {
  it.each([
    ['without naming a kind', {}],
    ['naming the Payments kind', { kind: 'PAYMENTS' }],
  ])('still works as before, created %s', async (_name, extra) => {
    const http = await signedIn();

    const created = await http
      .post('/internal/api-keys')
      .send({ label: 'Billing system', ...extra })
      .expect(201);

    expect(created.body).toMatchObject({
      kind: 'PAYMENTS',
      expiresAt: null,
      createdBy: { userId: http.user.id },
    });
    await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${created.body.key}`)
      .send({ amount: '150000', currency: 'VND', upstreamReference: 'o-1' })
      .expect(201);
  });
});

describe('an Agent key on the existing routes', () => {
  const someId = '00000000-0000-7000-8000-00000000beef';

  const call = (method: 'get' | 'post', path: string, key: string) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${key}`)
      .set('Origin', 'http://localhost:3000')
      .send({ amount: '150000', currency: 'VND', upstreamReference: 'o-1' });

  it.each([
    ['post', '/api/payments', 'INVALID_API_KEY'],
    ['get', `/api/payments/${someId}`, 'INVALID_API_KEY'],
    ['post', `/api/payments/${someId}/cancel`, 'INVALID_API_KEY'],
    ['post', `/api/payments/${someId}/attempts`, 'INVALID_API_KEY'],
    ['post', `/api/test-attempts/${someId}/outcome`, 'INVALID_API_KEY'],
    ['get', '/internal/payments', 'UNAUTHENTICATED'],
    ['get', '/internal/api-keys', 'UNAUTHENTICATED'],
    ['post', '/internal/api-keys', 'UNAUTHENTICATED'],
  ] as const)(
    '%s %s refuses it as an unknown key',
    async (method, path, code) => {
      const { key, id } = await createAgentKey(await signedIn());

      const res = await call(method, path, key);

      expect(res.status).toBe(401);
      expect(res.body.code).toBe(code);
      expect(await prisma.payment.count()).toBe(0);
      const row = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
      expect(row.lastUsedAt).toBeNull();
    },
  );

  it('is refused by a checkout endpoint as an unknown key', async () => {
    const { key } = await createAgentKey(await signedIn());

    const res = await call('post', '/api/checkout/payments', key);

    // Starting a checkout Payment answers any unknown key this way.
    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({ reason: 'INVALID_PUBLISHABLE_KEY' });
    expect(await prisma.payment.count()).toBe(0);
  });
});

describe('the Super Admin’s Organization list', () => {
  const counts = async (http: SignedInHttp) => {
    const res = await http.get('/internal/organizations').expect(200);
    return new Map(
      (res.body.items as { id: string; apiKeys: unknown }[]).map((o) => [
        o.id,
        o.apiKeys,
      ]),
    );
  };

  it('counts each Organization’s working API Keys by kind, across Modes', async () => {
    const busy = await createOrganization(prisma);
    const idle = await createOrganization(prisma);
    const admin = await signedIn('ORGANIZATION_ADMIN', busy);
    await admin.post('/internal/api-keys').send({ label: 'live' }).expect(201);
    await inTest(admin.post('/internal/api-keys'))
      .send({ label: 'test' })
      .expect(201);
    await createAgentKey(admin, 'working');
    const revoked = await createAgentKey(admin, 'revoked');
    await inTest(admin.post(`/internal/api-keys/${revoked.id}/revoke`)).expect(
      200,
    );
    pinned = new Date(Date.now() - 91 * 24 * 60 * 60 * 1000);
    await createAgentKey(admin, 'expired');
    pinned = null;

    const byOrganization = await counts(await signedIn('SUPER_ADMIN'));

    expect(byOrganization.get(busy)).toEqual({ payments: 2, agent: 1 });
    expect(byOrganization.get(idle)).toEqual({ payments: 0, agent: 0 });
  });
});

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import type { Mode } from '../../src/common/organization-scope.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { IdentityClock } from '../../src/identity/domain/services/clock.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { createPublishableKey } from '../setup/checkout.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 03: an Agent key works on the agent routes only, in Test
// Mode, for its own Organization (ADR 0013). Over HTTP on real PostgreSQL.

const DAY = 24 * 60 * 60 * 1000;
const PLANS = '/api/agent/pricing-plans';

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

let organizationId: string;
let admin: SignedInHttp;
beforeEach(async () => {
  pinned = null;
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  organizationId = await createOrganization(prisma);
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
});

async function createAgentKey(by: SignedInHttp = admin) {
  const res = await by
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  return res.body as { id: string; key: string; expiresAt: string };
}

async function createPlan(by: SignedInHttp, mode: Mode, name: string) {
  const res = await by
    .post('/internal/pricing-plans')
    .set('X-Mode', mode)
    .send({ name, amount: '199000' })
    .expect(201);
  return res.body as { id: string };
}

const asAgent = (key: string, path: string = PLANS) =>
  request(app.getHttpServer()).get(path).set(bearer(key));

const planNames = (body: { items: { name: string }[] }) =>
  body.items.map((plan) => plan.name);

/** The Organization's own Test plan, its Live plan, and another's Test plan. */
async function seedPlans() {
  const stranger = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId: await createOrganization(prisma, 'Stranger'),
  });
  await createPlan(admin, 'TEST', 'Own Test');
  await createPlan(admin, 'LIVE', 'Own Live');
  await createPlan(stranger, 'TEST', 'Foreign Test');
  return stranger;
}

describe('listing Pricing Plans with an Agent key', () => {
  it('returns only the key’s own Organization’s Test Pricing Plans', async () => {
    await seedPlans();
    const { key } = await createAgentKey();

    const res = await asAgent(key).expect(200);

    expect(planNames(res.body)).toEqual(['Own Test']);
    expect(res.body.items[0]).toMatchObject({
      amount: '199000',
      currency: 'VND',
      status: 'ACTIVE',
    });
  });

  it('takes the Organization and the Mode from the key, whatever the request says', async () => {
    const stranger = await seedPlans();
    const foreign = stranger.user.organizationId!;
    const { key } = await createAgentKey();
    const query = `?mode=live&organizationId=${foreign}`;

    for (const organization of [foreign, 'all']) {
      const res = await asAgent(key, `${PLANS}${query}`)
        .set('X-Mode', 'live')
        .set('X-Organization-Id', organization)
        .send({ mode: 'LIVE', organizationId: foreign })
        .expect(200);
      expect(planNames(res.body)).toEqual(['Own Test']);
    }
  });

  it('records when the key was last used', async () => {
    const { key, id } = await createAgentKey();

    await asAgent(key).expect(200);

    const row = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
    expect(row.lastUsedAt).not.toBeNull();
  });
});

const NOT_ACCEPTED =
  'This Agent key is not accepted. It may be unknown, revoked or expired, or its Organization is suspended. An Organization Admin can create a new Agent key in the Console.';

async function expectNotAccepted(key: string, path: string = PLANS) {
  const res = await asAgent(key, path).expect(401);
  expect(res.body).toMatchObject({
    code: 'INVALID_API_KEY',
    message: NOT_ACCEPTED,
  });
}

describe('an Agent key that has stopped working', () => {
  it('is refused on the next request once revoked', async () => {
    const { key, id } = await createAgentKey();
    await asAgent(key).expect(200);

    await admin
      .post(`/internal/api-keys/${id}/revoke`)
      .set('X-Mode', 'test')
      .expect(200);

    await expectNotAccepted(key);
  });

  it('is refused from the moment it expires, 90 days after creation', async () => {
    const created = new Date();
    pinned = created;
    const { key, id } = await createAgentKey();
    pinned = new Date(created.getTime() + 90 * DAY - 1);
    await asAgent(key).expect(200);
    const { lastUsedAt } = await prisma.apiKey.findUniqueOrThrow({
      where: { id },
    });

    pinned = new Date(created.getTime() + 90 * DAY);

    await expectNotAccepted(key);
    const row = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
    expect(row.lastUsedAt).toEqual(lastUsedAt);
  });

  it('is refused on the next request while its Organization is suspended', async () => {
    const { key } = await createAgentKey();
    await asAgent(key).expect(200);

    await prisma.organization.update({
      where: { id: organizationId },
      data: { status: 'SUSPENDED' },
    });

    await expectNotAccepted(key);
  });
});

describe('an agent route', () => {
  it.each([
    ['no credential', async () => null],
    ['an unknown key', async () => `pb_test_${'x'.repeat(43)}`],
    [
      'a Test Payments key',
      () => createApiKey(prisma, organizationId, 'p', 'TEST'),
    ],
    [
      'a Live Payments key',
      () => createApiKey(prisma, organizationId, 'p', 'LIVE'),
    ],
    [
      'a Publishable Key',
      async () =>
        (await createPublishableKey(prisma, organizationId, undefined, 'TEST'))
          .key,
    ],
    ['a User’s access token', async () => admin.accessToken],
  ])('refuses %s', async (_name, credential) => {
    const presented = await credential();
    const call = request(app.getHttpServer()).get(PLANS);
    if (presented) void call.set(bearer(presented));

    const res = await call.expect(401);

    expect(res.body).toMatchObject({
      code: 'INVALID_API_KEY',
      message: NOT_ACCEPTED,
    });
  });
});

const NOT_OFFERED =
  'An Agent key cannot do this. It can only set up Test Mode, through the operations PayBridge offers to agents. Anything else, such as going Live, API Keys, Users, Gateway Connections or Organization settings, needs a person in the Console.';

describe('an operation PayBridge does not offer to agents', () => {
  const someId = '00000000-0000-7000-8000-00000000beef';

  it.each([
    ['post', '/api/agent/api-keys'],
    ['get', '/api/agent/users'],
    ['post', '/api/agent/invitations'],
    ['get', '/api/agent/gateway-connections'],
    ['post', '/api/agent/organization'],
    ['post', `/api/agent/pricing-plans/${someId}/copy-to-live`],
    ['delete', '/api/agent/test-data'],
    ['post', `/api/agent/refunds`],
    ['post', `/api/agent/reviews/${someId}/resolution`],
    ['get', '/api/agent'],
  ] as const)('is refused in plain words: %s %s', async (method, path) => {
    const { key } = await createAgentKey();

    const res = await request(app.getHttpServer())
      [method](path)
      .set(bearer(key))
      .send({ label: 'more', mode: 'LIVE' })
      .expect(403);

    expect(res.body).toMatchObject({ code: 'FORBIDDEN', message: NOT_OFFERED });
    expect(await prisma.apiKey.count()).toBe(1);
  });

  it('tells nothing to a key that is not accepted', async () => {
    await expectNotAccepted(`pb_test_${'x'.repeat(43)}`, '/api/agent/users');
  });
});

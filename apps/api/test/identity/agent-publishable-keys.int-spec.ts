import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { bearer } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 06: an agent creates, lists and revokes Test Publishable
// Keys, recorded under its key and the key's creator (ADRs 0009, 0013 and
// 0014). Over HTTP on real PostgreSQL.

const prisma = createTestPrismaClient();
let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const KEYS = '/api/agent/publishable-keys';
const CONSOLE_KEYS = '/internal/publishable-keys';
const SHOP = 'https://shop.example.com';
const LABEL = 'Agent Cursor dev (created by Test ORGANIZATION_ADMIN)';

let organizationId: string;
let admin: SignedInHttp;
let agentKey: { id: string; key: string };
beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  organizationId = await createOrganization(prisma);
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  agentKey = created.body as { id: string; key: string };
});

const asAgent = {
  get: (path: string) =>
    request(app.getHttpServer()).get(path).set(bearer(agentKey.key)),
  post: (path: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(path)
      .set(bearer(agentKey.key))
      .send(body),
};

async function consoleKeys(
  mode: 'test' | 'live' = 'test',
  as: SignedInHttp = admin,
) {
  const res = await as.get(CONSOLE_KEYS).set('X-Mode', mode).expect(200);
  return res.body.items as unknown[];
}

async function consoleKey(
  mode: 'test' | 'live' = 'test',
  as: SignedInHttp = admin,
) {
  const res = await as
    .post(CONSOLE_KEYS)
    .set('X-Mode', mode)
    .send({ label: 'Landing page', allowedOrigins: [SHOP] })
    .expect(201);
  return res.body as { id: string; key: string };
}

/** The agent as the Console names a writer. */
const writtenByAgent = () => ({
  role: 'ORGANIZATION_ADMIN',
  name: 'Test ORGANIZATION_ADMIN',
  label: LABEL,
});

/** The stored audit columns: the Console's view does not show the key's id. */
async function auditColumns(id: string) {
  const row = await prisma.publishableKey.findUniqueOrThrow({ where: { id } });
  return {
    createdByApiKeyId: row.createdByApiKeyId,
    updatedByApiKeyId: row.updatedByApiKeyId,
    updatedByApiKeyLabel: row.updatedByApiKeyLabel,
    updatedByUserId: row.updatedByUserId,
  };
}

describe('creating a Publishable Key with an Agent key', () => {
  it('creates a Test key for localhost origins on any port', async () => {
    const allowedOrigins = ['http://localhost:5173', 'http://127.0.0.1:61234'];

    const res = await asAgent
      .post(KEYS, { label: 'My machine', allowedOrigins })
      .expect(201);

    expect(res.body).toMatchObject({
      label: 'My machine',
      allowedOrigins,
      revokedAt: null,
    });
    expect(res.body.key).toMatch(/^pb_pk_test_/);
    const listed = await asAgent.get(KEYS).expect(200);
    expect(listed.body.items).toEqual([res.body]);
    expect(await consoleKeys()).toEqual([
      { ...res.body, createdBy: writtenByAgent(), updatedBy: writtenByAgent() },
    ]);
    expect(await consoleKeys('live')).toEqual([]);
    expect(await auditColumns(res.body.id)).toMatchObject({
      createdByApiKeyId: agentKey.id,
      updatedByApiKeyId: agentKey.id,
      updatedByApiKeyLabel: 'Cursor dev',
      updatedByUserId: admin.user.id,
    });
  });

  it.each([
    ['no origins', []],
    ['an origin with a path', ['https://shop.example.com/pricing']],
    ['plain http on a public host', ['http://shop.example.com']],
  ])('refuses %s, as the Console does', async (_case, allowedOrigins) => {
    const res = await asAgent
      .post(KEYS, { label: 'x', allowedOrigins })
      .expect(400);

    expect(res.body.code).toBe('INVALID_ALLOWED_ORIGINS');
    expect(await consoleKeys()).toEqual([]);
  });

  it('refuses a blank label', async () => {
    const res = await asAgent
      .post(KEYS, { label: ' ', allowedOrigins: [SHOP] })
      .expect(400);

    expect(res.body.code).toBe('INVALID_PUBLISHABLE_KEY_LABEL');
  });
});

describe('revoking a Publishable Key with an Agent key', () => {
  it('revokes a key a User made, recorded under the agent', async () => {
    const { id, key } = await consoleKey();

    const res = await asAgent.post(`${KEYS}/${id}/revoke`).expect(200);

    expect(res.body).toEqual({ revoked: true });
    const listed = await asAgent.get(KEYS).expect(200);
    expect(listed.body.items).toMatchObject([{ id }]);
    expect(await consoleKeys()).toMatchObject([
      { id, updatedBy: writtenByAgent() },
    ]);
    expect(listed.body.items[0].revokedAt).not.toBeNull();
    expect(await auditColumns(id)).toMatchObject({
      createdByApiKeyId: null,
      updatedByApiKeyId: agentKey.id,
    });
    const refused = await request(app.getHttpServer())
      .get('/api/checkout/pricing-tables/00000000-0000-7000-8000-000000000000')
      .set(bearer(key))
      .set('Origin', SHOP)
      .expect(422);
    expect(refused.body.details).toEqual({ reason: 'INVALID_PUBLISHABLE_KEY' });
  });
});

describe('what an Agent key cannot do with Publishable Keys', () => {
  it('cannot see or revoke a Live key of its Organization', async () => {
    const live = await consoleKey('live');
    const before = await consoleKeys('live');

    const listed = await asAgent
      .get(`${KEYS}?mode=live`)
      .set('X-Mode', 'live')
      .expect(200);
    expect(listed.body.items).toEqual([]);
    const res = await asAgent
      .post(`${KEYS}/${live.id}/revoke`)
      .set('X-Mode', 'live')
      .expect(404);
    expect(res.body.code).toBe('PUBLISHABLE_KEY_NOT_FOUND');

    expect(await consoleKeys('live')).toEqual(before);
  });

  it("cannot see or revoke another Organization's key", async () => {
    const stranger = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId: await createOrganization(prisma, 'Stranger'),
    });
    const theirs = await consoleKey('test', stranger);
    const before = await consoleKeys('test', stranger);

    const listed = await asAgent.get(KEYS).expect(200);
    expect(listed.body.items).toEqual([]);
    await asAgent.post(`${KEYS}/${theirs.id}/revoke`).expect(404);

    expect(await consoleKeys('test', stranger)).toEqual(before);
  });

  it('is refused editing allowed origins in plain words', async () => {
    const { id } = await consoleKey();
    const before = await consoleKeys();

    const res = await asAgent
      .post(`${KEYS}/${id}/allowed-origins`, {
        allowedOrigins: ['https://evil.example.com'],
      })
      .expect(403);

    expect(res.body.message).toMatch(/^An Agent key cannot do this\./);
    expect(await consoleKeys()).toEqual(before);
  });
});

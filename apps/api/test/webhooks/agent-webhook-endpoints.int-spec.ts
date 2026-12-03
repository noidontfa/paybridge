import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import type { Mode } from '../../src/common/organization-scope.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { OutboxRelay } from '../../src/payment-core/infrastructure/queue/outbox-relay.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { connectFakeGateway, resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 07: a tool using an Agent key creates, lists and deletes
// Test Webhook Endpoints. Over HTTP on real PostgreSQL.

const ENDPOINTS = '/api/agent/webhook-endpoints';
const CONSOLE = '/internal/webhook-endpoints';
const LABEL = 'Agent Cursor dev (created by Test ORGANIZATION_ADMIN)';

const prisma = createTestPrismaClient();
let app: INestApplication;
let moduleRef: TestingModule;

/** Stands in for the system a Webhook Endpoint points at. */
let receiver: Server;
let receiverUrl: string;
let received: { path: string; signature: string; body: string }[] = [];

beforeAll(async () => {
  receiver = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      received.push({
        path: req.url ?? '',
        signature: req.headers['paybridge-signature'] as string,
        body: Buffer.concat(chunks).toString('utf8'),
      });
      res.end('ok');
    });
  });
  await new Promise<void>((done) => receiver.listen(0, '127.0.0.1', done));
  receiverUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;

  moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});
afterAll(async () => {
  await app.close();
  receiver.closeAllConnections();
  await new Promise((done) => receiver.close(done));
  await prisma.$disconnect();
});

let organizationId: string;
let admin: SignedInHttp;
let agent: { id: string; key: string };
beforeEach(async () => {
  await resetDatabase(prisma);
  received = [];
  await prisma.apiKey.deleteMany();
  organizationId = await createOrganization(prisma);
  admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  agent = await createAgentKey(admin);
});

async function createAgentKey(by: SignedInHttp) {
  const res = await by
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  return res.body as { id: string; key: string };
}

const asAgent = (key: string = agent.key) => {
  const server = request(app.getHttpServer());
  return {
    get: (path: string) => server.get(path).set(bearer(key)),
    post: (path: string) => server.post(path).set(bearer(key)),
    delete: (path: string) => server.delete(path).set(bearer(key)),
  };
};

const body = (overrides: Record<string, unknown> = {}) => ({
  url: 'https://erp.example.com/paybridge',
  eventKinds: ['payment.succeeded'],
  ...overrides,
});

interface Created {
  id: string;
  secret: string;
  secretPrefix: string;
}

async function createEndpoint(
  overrides: Record<string, unknown> = {},
): Promise<Created> {
  const res = await asAgent().post(ENDPOINTS).send(body(overrides)).expect(201);
  return res.body as Created;
}

/** A Webhook Endpoint a User registers in the Console, in `mode`. */
async function consoleEndpoint(
  by: SignedInHttp,
  mode: 'test' | 'live',
  url: string,
): Promise<Created> {
  const res = await by
    .post(CONSOLE)
    .set('X-Mode', mode)
    .send(body({ url }))
    .expect(201);
  return res.body as Created;
}

const urls = (res: { body: { items: { url: string }[] } }) =>
  res.body.items.map((endpoint) => endpoint.url);

describe('creating a Webhook Endpoint with an Agent key', () => {
  it('creates a Test endpoint and returns its signing secret', async () => {
    const res = await asAgent()
      .post(ENDPOINTS)
      .send(body({ eventKinds: ['payment.created', 'payment.succeeded'] }))
      .expect(201);

    expect(res.body).toMatchObject({
      url: 'https://erp.example.com/paybridge',
      eventKinds: ['payment.created', 'payment.succeeded'],
      status: 'ENABLED',
    });
    expect(res.body.secret).toMatch(/^whsec_pb_[A-Za-z0-9_-]{40,}$/);
    expect(res.body.secret.startsWith(res.body.secretPrefix)).toBe(true);
  });

  it('records the Agent key and its creator on the endpoint', async () => {
    const created = await createEndpoint();

    const seen = await admin.get(CONSOLE).set('X-Mode', 'test').expect(200);

    expect(seen.body.items[0]).toMatchObject({
      id: created.id,
      updatedBy: {
        name: 'Test ORGANIZATION_ADMIN',
        role: 'ORGANIZATION_ADMIN',
        label: LABEL,
      },
    });
    await expect(
      prisma.webhookEndpoint.findUniqueOrThrow({ where: { id: created.id } }),
    ).resolves.toMatchObject({
      organizationId,
      mode: 'TEST',
      updatedByUserId: admin.user.id,
      updatedByApiKeyId: agent.id,
      updatedByApiKeyLabel: 'Cursor dev',
    });
  });

  it('takes the Organization and the Mode from the key, whatever the request says', async () => {
    const foreign = await createOrganization(prisma, 'Stranger');

    const res = await asAgent()
      .post(`${ENDPOINTS}?mode=live&organizationId=${foreign}`)
      .set('X-Mode', 'live')
      .set('X-Organization-Id', foreign)
      .send(body({ mode: 'LIVE', organizationId: foreign }))
      .expect(201);

    await expect(
      prisma.webhookEndpoint.findUniqueOrThrow({ where: { id: res.body.id } }),
    ).resolves.toMatchObject({ organizationId, mode: 'TEST' });
  });

  it.each([
    ['an unknown kind', { eventKinds: ['payment.refunded'] }, undefined],
    ['no kind', { eventKinds: [] }, undefined],
    [
      'a URL with credentials',
      { url: 'https://u:p@example.com/x' },
      'INVALID_WEBHOOK_URL',
    ],
  ])('refuses %s as the Console does', async (_name, overrides, code) => {
    const res = await asAgent().post(ENDPOINTS).send(body(overrides));

    expect(res.status).toBe(400);
    if (code) expect(res.body.code).toBe(code);
    expect(await prisma.webhookEndpoint.count()).toBe(0);
  });
});

describe('listing Webhook Endpoints with an Agent key', () => {
  it('returns only the key’s own Organization’s Test endpoints', async () => {
    const stranger = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId: await createOrganization(prisma, 'Stranger'),
    });
    await consoleEndpoint(admin, 'test', 'https://own-test.example.com/x');
    await consoleEndpoint(admin, 'live', 'https://own-live.example.com/x');
    await consoleEndpoint(stranger, 'test', 'https://foreign.example.com/x');
    const foreign = stranger.user.organizationId!;

    const res = await asAgent()
      .get(`${ENDPOINTS}?mode=live&organizationId=${foreign}`)
      .set('X-Mode', 'live')
      .set('X-Organization-Id', foreign)
      .expect(200);

    expect(urls(res)).toEqual(['https://own-test.example.com/x']);
  });

  it('never returns the signing secret after the create response', async () => {
    const created = await createEndpoint();

    const res = await asAgent().get(ENDPOINTS).expect(200);

    expect(res.body.items[0]).toMatchObject({
      id: created.id,
      secretPrefix: created.secretPrefix,
      failing: false,
    });
    expect(res.body.items[0]).not.toHaveProperty('secret');
    expect(res.text).not.toContain(created.secret);
    const seen = await admin.get(CONSOLE).set('X-Mode', 'test').expect(200);
    expect(seen.text).not.toContain(created.secret);
  });

  it('offers no other way to read an endpoint or its secret', async () => {
    const { id, secret } = await createEndpoint();

    for (const path of [
      `${ENDPOINTS}/${id}`,
      `${ENDPOINTS}/${id}/secret`,
      `${ENDPOINTS}/${id}/secret-rolls`,
    ]) {
      const res = await asAgent().get(path).expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
      expect(res.text).not.toContain(secret);
    }
  });

  it.each(['', '/disable', '/enable', '/roll-secret', '/test'])(
    'does not let an agent change an endpoint: POST :id%s',
    async (suffix) => {
      const { id, secretPrefix } = await createEndpoint();

      await asAgent()
        .post(`${ENDPOINTS}/${id}${suffix}`)
        .send({ url: 'https://elsewhere.example.com/x' })
        .expect(403);

      const res = await asAgent().get(ENDPOINTS).expect(200);
      expect(res.body.items[0]).toMatchObject({
        url: 'https://erp.example.com/paybridge',
        status: 'ENABLED',
        secretPrefix,
      });
    },
  );
});

describe('deleting a Webhook Endpoint with an Agent key', () => {
  it('removes it and records the Agent key and its creator', async () => {
    const { id } = await consoleEndpoint(
      admin,
      'test',
      'https://old.example.com/x',
    );

    await asAgent().delete(`${ENDPOINTS}/${id}`).expect(204);

    expect(urls(await asAgent().get(ENDPOINTS).expect(200))).toEqual([]);
    // A deleted endpoint is hidden from every read, so look at the row.
    const row = await prisma.webhookEndpoint.findUniqueOrThrow({
      where: { id },
    });
    expect(row.deletedAt).not.toBeNull();
    expect(row).toMatchObject({
      updatedByUserId: admin.user.id,
      updatedByApiKeyId: agent.id,
      updatedByApiKeyLabel: 'Cursor dev',
    });
  });

  it('does not find a Live endpoint, nor another Organization’s', async () => {
    const stranger = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId: await createOrganization(prisma, 'Stranger'),
    });
    const live = await consoleEndpoint(
      admin,
      'live',
      'https://own-live.example.com/x',
    );
    const foreign = await consoleEndpoint(
      stranger,
      'test',
      'https://foreign.example.com/x',
    );

    for (const { id } of [live, foreign]) {
      const res = await asAgent()
        .delete(`${ENDPOINTS}/${id}`)
        .set('X-Mode', 'live')
        .set('X-Organization-Id', stranger.user.organizationId!)
        .expect(404);
      expect(res.body.code).toBe('WEBHOOK_ENDPOINT_NOT_FOUND');
    }

    expect(
      await prisma.webhookEndpoint.count({ where: { deletedAt: null } }),
    ).toBe(2);
  });
});

async function createPayment(mode: Mode): Promise<string> {
  const key = await createApiKey(prisma, organizationId, 'p', mode);
  const res = await request(app.getHttpServer())
    .post('/api/payments')
    .set(bearer(key))
    .send({
      amount: '150000',
      currency: 'VND',
      upstreamReference: `order-${mode}`,
    })
    .expect(201);
  return res.body.id as string;
}

/** A receiver's check of the signature, written from the documented scheme. */
function signedWith(secret: string, header: string, body: string): boolean {
  const [, t, v1] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header) ?? [];
  return (
    createHmac('sha256', secret).update(`${t}.${body}`).digest('hex') === v1
  );
}

describe('a Webhook Endpoint created with an Agent key', () => {
  it('receives only Test Mode Webhooks, signed with the returned secret', async () => {
    await connectFakeGateway(prisma, 'TEST');
    const { secret } = await createEndpoint({
      url: `${receiverUrl}/agent`,
      eventKinds: ['payment.created'],
    });
    await admin
      .post(CONSOLE)
      .set('X-Mode', 'live')
      .send({ url: `${receiverUrl}/live`, eventKinds: ['payment.created'] })
      .expect(201);
    const testPayment = await createPayment('TEST');
    const livePayment = await createPayment('LIVE');

    await moduleRef.get(OutboxRelay).publishPending();
    // Both Payment Events are delivered, so the Live one has had its chance.
    await expect.poll(() => received.length, { timeout: 10_000 }).toBe(2);
    await expect
      .poll(() => prisma.webhookDelivery.count({ where: { lockedAt: null } }))
      .toBe(2);

    const got = Object.fromEntries(
      received.map((r) => [r.path, JSON.parse(r.body)]),
    );
    expect(got['/agent']).toMatchObject({
      mode: 'test',
      data: { paymentId: testPayment },
    });
    expect(got['/live']).toMatchObject({
      mode: 'live',
      data: { paymentId: livePayment },
    });
    const hook = received.find((r) => r.path === '/agent')!;
    expect(signedWith(secret, hook.signature, hook.body)).toBe(true);
  });
});

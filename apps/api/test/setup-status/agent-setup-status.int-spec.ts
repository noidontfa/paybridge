import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { ProvisionTestGateway } from '../../src/payment-core/application/use-cases/provision-test-gateway.js';
import { bearer } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 09: an agent reads what is set up in Test Mode, what is
// missing, what to do next and which steps need a person in the Console (spec
// stories 36 and 37). Over HTTP on real PostgreSQL.

const STATUS = '/api/agent/setup-status';
const PLANS = '/api/agent/pricing-plans';
const TABLES = '/api/agent/pricing-tables';
const KEYS = '/api/agent/publishable-keys';
const ENDPOINTS = '/api/agent/webhook-endpoints';

const prisma = createTestPrismaClient();
let moduleRef: TestingModule;
let app: INestApplication;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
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

interface Setup {
  readonly organizationId: string;
  readonly admin: SignedInHttp;
  readonly agentKey: string;
}

/** An Organization as PayBridge creates it, with an Agent key. */
async function organization(name = 'Test Organization'): Promise<Setup> {
  const organizationId = await createOrganization(prisma, name);
  await moduleRef.get(ProvisionTestGateway).forOrganization(organizationId);
  const admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  return { organizationId, admin, agentKey: created.body.key as string };
}

let mine: Setup;
beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  await prisma.publishableKey.deleteMany();
  mine = await organization();
});

const server = () => app.getHttpServer();
const agent = (key = mine.agentKey) => ({
  get: (path: string) => request(server()).get(path).set(bearer(key)),
  post: (path: string, body: object = {}) =>
    request(server()).post(path).set(bearer(key)).send(body),
  delete: (path: string) => request(server()).delete(path).set(bearer(key)),
});

interface Step {
  step: string;
  title: string;
  done: boolean;
  needsPersonInConsole: boolean;
  nextAction: string | null;
}
interface Status {
  mode: string;
  complete: boolean;
  testGateway: { gatewayId: string; status: string };
  steps: Step[];
  next: {
    step: string | null;
    needsPersonInConsole: boolean;
    action: string;
  };
  onlyInConsole: { task: string; description: string }[];
}

async function status(key?: string): Promise<Status> {
  return (await agent(key).get(STATUS).expect(200)).body as Status;
}

const done = (body: Status) =>
  Object.fromEntries(body.steps.map((s) => [s.step, s.done]));
const stepOf = (body: Status, name: string) =>
  body.steps.find((s) => s.step === name)!;

const look = {
  mainColor: '#4f46e5',
  theme: 'light',
  language: 'en',
  buttonText: 'Buy now',
};

async function createPlan(extra: object = {}, key?: string): Promise<string> {
  const res = await agent(key)
    .post(PLANS, { name: 'Pro', amount: '250000', ...extra })
    .expect(201);
  return res.body.id as string;
}
async function createTable(planId: string, key?: string): Promise<string> {
  const res = await agent(key)
    .post(TABLES, { name: 'Home page', planIds: [planId], ...look })
    .expect(201);
  return res.body.id as string;
}
async function createPublishableKey(key?: string): Promise<string> {
  const res = await agent(key)
    .post(KEYS, {
      label: 'My machine',
      allowedOrigins: ['http://localhost:5173'],
    })
    .expect(201);
  return res.body.id as string;
}
async function createEndpoint(key?: string): Promise<string> {
  const res = await agent(key)
    .post(ENDPOINTS, {
      url: 'http://localhost:9998/webhooks',
      eventKinds: ['payment.succeeded'],
    })
    .expect(201);
  return res.body.id as string;
}
async function setUpEverything(key?: string) {
  const planId = await createPlan({}, key);
  const tableId = await createTable(planId, key);
  const publishableKeyId = await createPublishableKey(key);
  const endpointId = await createEndpoint(key);
  return { planId, tableId, publishableKeyId, endpointId };
}

async function testGatewayConnection(setup = mine) {
  return prisma.gatewayConnection.findFirstOrThrow({
    where: {
      organizationId: setup.organizationId,
      mode: 'TEST',
      gatewayId: 'test',
    },
  });
}
async function disableTestGateway() {
  const { id } = await testGatewayConnection();
  await mine.admin
    .post(`/internal/gateway-connections/${id}/disable`)
    .set('X-Mode', 'test')
    .expect(200);
}

const NOTHING_SET_UP = {
  TEST_GATEWAY: true,
  PRICING_PLAN: false,
  PRICING_TABLE: false,
  PUBLISHABLE_KEY: false,
  WEBHOOK_ENDPOINT: false,
};
const ALL_DONE = {
  TEST_GATEWAY: true,
  PRICING_PLAN: true,
  PRICING_TABLE: true,
  PUBLISHABLE_KEY: true,
  WEBHOOK_ENDPOINT: true,
};

describe('reading the setup status with an Agent key', () => {
  it('says what a new Organization has and what to do next', async () => {
    const body = await status();

    expect(body.mode).toBe('TEST');
    expect(body.complete).toBe(false);
    expect(body.testGateway).toEqual({ gatewayId: 'test', status: 'ENABLED' });
    expect(body.steps.map((s) => s.step)).toEqual(Object.keys(NOTHING_SET_UP));
    expect(done(body)).toEqual(NOTHING_SET_UP);
    expect(stepOf(body, 'TEST_GATEWAY')).toEqual({
      step: 'TEST_GATEWAY',
      title: 'Test Gateway Connection',
      done: true,
      needsPersonInConsole: false,
      nextAction: null,
    });
    expect(stepOf(body, 'PRICING_PLAN')).toEqual({
      step: 'PRICING_PLAN',
      title: 'Pricing Plan',
      done: false,
      needsPersonInConsole: false,
      nextAction: 'Create a Pricing Plan.',
    });
    expect(body.next).toEqual({
      step: 'PRICING_PLAN',
      needsPersonInConsole: false,
      action: 'Create a Pricing Plan.',
    });
  });

  it('always names what only a person can do in the Console', async () => {
    const empty = await status();
    await setUpEverything();
    const full = await status();

    expect(empty.onlyInConsole.map((t) => t.task)).toEqual([
      'GATEWAY_CONNECTION',
      'GO_LIVE',
      'API_KEYS',
      'RESOLVE_REVIEW',
    ]);
    expect(full.onlyInConsole).toEqual(empty.onlyInConsole);
    for (const { description } of empty.onlyInConsole) {
      expect(description).toContain('person in the Console');
    }
  });

  it('marks each step done as the agent creates it', async () => {
    const planId = await createPlan();
    expect(done(await status())).toEqual({
      ...NOTHING_SET_UP,
      PRICING_PLAN: true,
    });

    await createTable(planId);
    expect((await status()).next.step).toBe('PUBLISHABLE_KEY');

    await createPublishableKey();
    expect((await status()).next.step).toBe('WEBHOOK_ENDPOINT');

    await createEndpoint();
    const body = await status();
    expect(done(body)).toEqual(ALL_DONE);
    expect(body.complete).toBe(true);
    expect(body.steps.map((s) => s.nextAction)).toEqual(Array(5).fill(null));
    expect(body.next).toEqual({
      step: null,
      needsPersonInConsole: false,
      action:
        'Test Mode is set up. Read the Embedded Checkout snippet for a Pricing Table and a Publishable Key, paste it into your page, and pay with the Test Gateway to check it.',
    });
  });

  it('counts what a User set up in the Console too', async () => {
    await mine.admin
      .post('/internal/pricing-plans')
      .set('X-Mode', 'test')
      .send({ name: 'Basic', amount: '99000' })
      .expect(201);

    expect(stepOf(await status(), 'PRICING_PLAN').done).toBe(true);
  });

  it('stops counting what is archived, revoked or deleted', async () => {
    const { planId, publishableKeyId, endpointId } = await setUpEverything();

    await agent().post(`${PLANS}/${planId}/archive`).expect(200);
    await agent().post(`${KEYS}/${publishableKeyId}/revoke`).expect(200);
    await agent().delete(`${ENDPOINTS}/${endpointId}`).expect(204);

    const body = await status();
    expect(done(body)).toEqual(NOTHING_SET_UP);
    expect(stepOf(body, 'PRICING_TABLE').nextAction).toBe(
      'No Pricing Table shows an active Pricing Plan. Update a Pricing Table so that it holds one, or create a new Pricing Table.',
    );
  });

  it('does not count a disabled Webhook Endpoint', async () => {
    const { endpointId } = await setUpEverything();
    await mine.admin
      .post(`/internal/webhook-endpoints/${endpointId}/disable`)
      .set('X-Mode', 'test')
      .expect(200);

    expect(stepOf(await status(), 'WEBHOOK_ENDPOINT').done).toBe(false);
  });

  it('does not count a Pricing Table whose Pricing Plans allow no enabled PaymentGateway', async () => {
    await createTable(await createPlan({ allowedGatewayIds: ['stripe'] }));

    expect(stepOf(await status(), 'PRICING_TABLE')).toMatchObject({
      done: false,
      needsPersonInConsole: false,
      nextAction:
        'No Pricing Table shows a Pricing Plan that an enabled PaymentGateway can take. Update the Pricing Plan so that it allows the Test Gateway.',
    });
  });
});

describe('the Test Gateway Connection in the setup status', () => {
  it('sends a disabled one to a person in the Console', async () => {
    await createTable(await createPlan());
    await disableTestGateway();

    const body = await status();

    expect(body.testGateway).toEqual({ gatewayId: 'test', status: 'DISABLED' });
    const action =
      'Ask a person to enable the Test Gateway Connection in the Console, in Test Mode, under Settings, Gateway Connections. An Agent key cannot do this.';
    expect(stepOf(body, 'TEST_GATEWAY')).toMatchObject({
      done: false,
      needsPersonInConsole: true,
      nextAction: action,
    });
    expect(body.next).toEqual({
      step: 'TEST_GATEWAY',
      needsPersonInConsole: true,
      action,
    });
    expect(stepOf(body, 'PRICING_TABLE')).toMatchObject({
      done: false,
      needsPersonInConsole: true,
    });
  });

  it('sends a missing one to a person in the Console', async () => {
    const { id } = await testGatewayConnection();
    await mine.admin
      .delete(`/internal/gateway-connections/${id}`)
      .set('X-Mode', 'test')
      .expect(204);

    const body = await status();

    expect(body.testGateway).toEqual({
      gatewayId: 'test',
      status: 'NOT_CONNECTED',
    });
    expect(stepOf(body, 'TEST_GATEWAY')).toMatchObject({
      done: false,
      needsPersonInConsole: true,
      nextAction:
        'Ask a person to connect the Test Gateway in the Console, in Test Mode, under Settings, Gateway Connections. It needs no credentials. An Agent key cannot do this.',
    });
  });

  it('carries the status and nothing else of any Gateway Connection', async () => {
    const stored = await testGatewayConnection();

    const res = await agent().get(STATUS).expect(200);

    expect(res.body.testGateway).toEqual({
      gatewayId: 'test',
      status: 'ENABLED',
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(stored.id);
    expect(text).not.toContain(stored.credentialsCiphertext);
    expect(text).not.toContain('credential');
  });
});

describe('what the setup status is read from', () => {
  it("is the key's Test Mode only, whatever the request says", async () => {
    const plan = await mine.admin
      .post('/internal/pricing-plans')
      .set('X-Mode', 'live')
      .send({ name: 'Live Pro', amount: '250000' })
      .expect(201);
    await mine.admin
      .post('/internal/pricing-tables')
      .set('X-Mode', 'live')
      .send({ name: 'Live', planIds: [plan.body.id], ...look })
      .expect(201);
    await mine.admin
      .post('/internal/publishable-keys')
      .set('X-Mode', 'live')
      .send({ label: 'Live', allowedOrigins: ['https://shop.example.com'] })
      .expect(201);
    await mine.admin
      .post('/internal/webhook-endpoints')
      .set('X-Mode', 'live')
      .send({
        url: 'https://shop.example.com/webhooks',
        eventKinds: ['payment.succeeded'],
      })
      .expect(201);

    const res = await agent()
      .get(`${STATUS}?mode=live&organizationId=x`)
      .set('X-Mode', 'live')
      .expect(200);

    expect(done(res.body as Status)).toEqual(NOTHING_SET_UP);
  });

  it("is the key's Organization only", async () => {
    const stranger = await organization('Stranger');
    await setUpEverything(stranger.agentKey);
    await disableTestGateway();

    const theirs = await status(stranger.agentKey);
    const own = await agent()
      .get(STATUS)
      .set('X-Organization-Id', stranger.organizationId)
      .expect(200);

    expect(done(theirs)).toEqual(ALL_DONE);
    expect(done(own.body as Status)).toEqual({
      ...NOTHING_SET_UP,
      TEST_GATEWAY: false,
    });
  });
});

describe('the Permission to read the Test Gateway status', () => {
  it('is held by an Agent key and by no User', async () => {
    const listed = await mine.admin
      .get('/internal/api-keys/agent-permissions')
      .expect(200);
    const superAdmin = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });
    const me = await superAdmin.get('/internal/auth/me').expect(200);

    expect(listed.body.permissions).toContain('test-gateway:view');
    expect(me.body.permissions).not.toContain('test-gateway:view');
    await superAdmin.get(STATUS).expect(401);
  });

  it('opens no Gateway Connection to an Agent key', async () => {
    const { id } = await testGatewayConnection();
    const connections = '/api/agent/gateway-connections';

    await agent().get(connections).expect(403);
    await agent().post(connections, { gatewayId: 'test' }).expect(403);
    await agent().post(`${connections}/${id}/disable`).expect(403);
    await agent().delete(`${connections}/${id}`).expect(403);
    await agent().post(`${STATUS}`).expect(403);
    await agent().get('/internal/gateway-connections').expect(401);

    expect((await testGatewayConnection()).enabled).toBe(true);
  });
});

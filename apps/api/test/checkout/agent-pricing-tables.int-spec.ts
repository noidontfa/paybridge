import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import {
  pricingTableListSchema,
  pricingTableSchema,
  publicPricingTableSchema,
} from '../contract/console/pricing-tables.js';
import { bearer } from '../setup/api-keys.js';
import { createPublishableKey, SHOP_ORIGIN } from '../setup/checkout.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 05: an agent creates, updates and deletes Test Pricing
// Tables, recorded under its key and the key's creator (ADRs 0013 and 0014).
// Over HTTP on real PostgreSQL.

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

const TABLES = '/api/agent/pricing-tables';
const AGENT_PLANS = '/api/agent/pricing-plans';
const CONSOLE_TABLES = '/internal/pricing-tables';
const CONSOLE_PLANS = '/internal/pricing-plans';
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
  delete: (path: string) =>
    request(app.getHttpServer()).delete(path).set(bearer(agentKey.key)),
};

async function createPlan(name: string): Promise<string> {
  const res = await asAgent
    .post(AGENT_PLANS, { name, amount: '250000' })
    .expect(201);
  return res.body.id as string;
}

async function consolePlan(
  as: SignedInHttp,
  name: string,
  mode: 'test' | 'live' = 'test',
): Promise<string> {
  const res = await as
    .post(CONSOLE_PLANS)
    .set('X-Mode', mode)
    .send({ name, amount: '250000' })
    .expect(201);
  return res.body.id as string;
}

const look = {
  mainColor: '#4f46e5',
  theme: 'dark',
  language: 'en',
  buttonText: 'Buy now',
};

const homePage = (planIds: string[], extra: object = {}) => ({
  name: 'Home page',
  planIds,
  ...look,
  ...extra,
});

/** A Pricing Table made in the Console in `mode`. */
async function consoleTable(
  as: SignedInHttp,
  planIds: string[],
  mode: 'test' | 'live' = 'test',
): Promise<string> {
  const res = await as
    .post(CONSOLE_TABLES)
    .set('X-Mode', mode)
    .send(homePage(planIds))
    .expect(201);
  return res.body.id as string;
}

/** A Pricing Table as the Console shows it in `mode`. */
async function inConsole(
  id: string,
  mode: 'test' | 'live' = 'test',
  as: SignedInHttp = admin,
) {
  const res = await as
    .get(`${CONSOLE_TABLES}/${id}`)
    .set('X-Mode', mode)
    .expect(200);
  return res.body;
}

async function consoleTables(mode: 'test' | 'live') {
  const res = await admin.get(CONSOLE_TABLES).set('X-Mode', mode).expect(200);
  return res.body.items as unknown[];
}

/** A Pricing Table as an agent reads it: without the User who changed it. */
const agentTableSchema = pricingTableSchema.omit({ updatedBy: true });

const writtenByAgent = () => ({
  userId: admin.user.id,
  role: 'ORGANIZATION_ADMIN',
  name: 'Test ORGANIZATION_ADMIN',
  label: LABEL,
});

/** The stored audit columns: the Console's view does not show the key's id. */
async function auditColumns(id: string) {
  const row = await prisma.pricingTable.findUniqueOrThrow({ where: { id } });
  return {
    apiKeyId: row.updatedByApiKeyId,
    apiKeyLabel: row.updatedByApiKeyLabel,
    creatorId: row.updatedByUserId,
  };
}

const recordedForAgent = () => ({
  apiKeyId: agentKey.id,
  apiKeyLabel: 'Cursor dev',
  creatorId: admin.user.id,
});

describe('creating a Pricing Table with an Agent key', () => {
  it('creates a Test Pricing Table of three Pricing Plans, one recommended', async () => {
    const basic = await createPlan('Basic');
    const pro = await createPlan('Pro');
    const team = await createPlan('Team');
    const body = homePage([basic, pro, team], { recommendedPlanId: pro });

    const res = await asAgent.post(TABLES, body).expect(201);

    expect(res.body).toMatchObject(body);
    agentTableSchema.parse(res.body);
    const listed = await asAgent.get(TABLES).expect(200);
    expect(listed.body.items).toEqual([res.body]);
    pricingTableListSchema
      .extend({ items: z.array(agentTableSchema) })
      .parse(listed.body);
    expect(await inConsole(res.body.id)).toEqual({
      ...res.body,
      updatedBy: writtenByAgent(),
    });
    expect(await auditColumns(res.body.id)).toEqual(recordedForAgent());
  });

  it('creates a table of one Pricing Plan with none recommended', async () => {
    const pro = await createPlan('Pro');

    const res = await asAgent.post(TABLES, homePage([pro])).expect(201);

    expect(res.body).toMatchObject({ planIds: [pro], recommendedPlanId: null });
  });

  it.each([
    ['no Pricing Plan', () => ({ planIds: [] }), 'planIds'],
    ['four Pricing Plans', (p: string[]) => ({ planIds: p }), 'planIds'],
    [
      'a recommended Pricing Plan not in the table',
      (p: string[]) => ({ planIds: [p[0]], recommendedPlanId: p[1] }),
      'recommendedPlanId',
    ],
  ])(
    'refuses %s, as the Console does, on create and update',
    async (_case, change, field) => {
      const plans: string[] = [];
      for (const name of ['A', 'B', 'C', 'D']) {
        plans.push(await createPlan(name));
      }
      const id = await consoleTable(admin, [plans[0]!]);
      const before = await inConsole(id);

      for (const path of [TABLES, `${TABLES}/${id}`]) {
        const res = await asAgent
          .post(path, { ...homePage([]), ...change(plans) })
          .expect(400);
        expect(res.body).toMatchObject({
          code: 'INVALID_PRICING_TABLE',
          details: { field },
        });
      }

      expect(await consoleTables('test')).toEqual([before]);
    },
  );
});

/** What a Customer's browser is shown on a page embedding the table. */
async function onThePage(publishableKey: string, id: string) {
  const res = await request(app.getHttpServer())
    .get(`/api/checkout/pricing-tables/${id}`)
    .set(bearer(publishableKey))
    .set('Origin', SHOP_ORIGIN);
  return res;
}

describe('updating a Pricing Table with an Agent key', () => {
  it('replaces the Pricing Plans of a table a User made, on every page embedding it', async () => {
    const basic = await consolePlan(admin, 'Basic');
    const pro = await createPlan('Pro');
    const id = await consoleTable(admin, [basic]);
    const { key } = await createPublishableKey(
      prisma,
      organizationId,
      [SHOP_ORIGIN],
      'TEST',
    );
    const edited = {
      name: 'Promotion',
      planIds: [pro, basic],
      recommendedPlanId: pro,
      mainColor: '#16a34a',
      theme: 'light',
      language: 'vi',
      buttonText: 'Mua ngay',
    };

    const res = await asAgent.post(`${TABLES}/${id}`, edited).expect(200);

    expect(res.body).toMatchObject({ id, ...edited });
    agentTableSchema.parse(res.body);
    expect(await inConsole(id)).toEqual({
      ...res.body,
      updatedBy: writtenByAgent(),
    });
    expect(await auditColumns(id)).toEqual(recordedForAgent());
    const shown = await onThePage(key, id);
    expect(shown.status).toBe(200);
    const page = publicPricingTableSchema.parse(shown.body);
    expect(page.plans.map((p) => [p.id, p.recommended])).toEqual([
      [pro, true],
      [basic, false],
    ]);
  });
});

describe('deleting a Pricing Table with an Agent key', () => {
  it('deletes it, leaving its Pricing Plans', async () => {
    const pro = await createPlan('Pro');
    const id = await consoleTable(admin, [pro]);

    const res = await asAgent.delete(`${TABLES}/${id}`).expect(200);

    expect(res.body).toEqual({ deleted: true });
    expect(await consoleTables('test')).toEqual([]);
    const plans = await asAgent.get(AGENT_PLANS).expect(200);
    expect(plans.body.items).toMatchObject([{ id: pro, status: 'ACTIVE' }]);
    const again = await asAgent.delete(`${TABLES}/${id}`).expect(404);
    expect(again.body.code).toBe('PRICING_TABLE_NOT_FOUND');
  });
});

describe('an Agent key and Live', () => {
  it('cannot add a Live Pricing Plan to a Test Pricing Table', async () => {
    const test = await createPlan('Pro');
    const live = await consolePlan(admin, 'Live Pro', 'live');
    const id = await consoleTable(admin, [test]);
    const before = await inConsole(id);

    for (const path of [TABLES, `${TABLES}/${id}`]) {
      const res = await asAgent
        .post(`${path}?mode=live`, {
          ...homePage([test, live]),
          mode: 'LIVE',
        })
        .set('X-Mode', 'live')
        .expect(404);
      expect(res.body.code).toBe('PRICING_PLAN_NOT_FOUND');
    }

    expect(await consoleTables('test')).toEqual([before]);
    expect(await consoleTables('live')).toEqual([]);
  });

  it('cannot see, change or delete a Live Pricing Table of the same Organization', async () => {
    const live = await consolePlan(admin, 'Live Pro', 'live');
    const id = await consoleTable(admin, [live], 'live');
    const before = await inConsole(id, 'live');
    const test = await createPlan('Pro');

    const listed = await asAgent
      .get(`${TABLES}?mode=live`)
      .set('X-Mode', 'live')
      .expect(200);
    expect(listed.body.items).toEqual([]);
    for (const call of [
      asAgent.post(`${TABLES}/${id}`, homePage([test])),
      asAgent.delete(`${TABLES}/${id}`),
    ]) {
      const res = await call.set('X-Mode', 'live').expect(404);
      expect(res.body.code).toBe('PRICING_TABLE_NOT_FOUND');
    }

    expect(await inConsole(id, 'live')).toEqual(before);
  });

  it('is refused Copy to Live in plain words', async () => {
    const pro = await createPlan('Pro');
    const id = await consoleTable(admin, [pro]);

    const res = await asAgent.post(`${TABLES}/${id}/copy-to-live`).expect(403);

    expect(res.body.code).toBe('FORBIDDEN');
    expect(res.body.message).toMatch(/^An Agent key cannot do this\./);
    expect(await consoleTables('live')).toEqual([]);
  });
});

describe('an Agent key and another Organization', () => {
  it('cannot list, change, delete or borrow from its Pricing Tables', async () => {
    const stranger = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId: await createOrganization(prisma, 'Stranger'),
    });
    const theirPlan = await consolePlan(stranger, 'Theirs');
    const theirTable = await consoleTable(stranger, [theirPlan]);
    const before = await inConsole(theirTable, 'test', stranger);
    const mine = await createPlan('Mine');

    const listed = await asAgent.get(TABLES).expect(200);
    expect(listed.body.items).toEqual([]);
    await asAgent.post(`${TABLES}/${theirTable}`, homePage([mine])).expect(404);
    await asAgent.delete(`${TABLES}/${theirTable}`).expect(404);
    const borrowed = await asAgent
      .post(TABLES, homePage([mine, theirPlan]))
      .expect(404);
    expect(borrowed.body.code).toBe('PRICING_PLAN_NOT_FOUND');

    expect(await inConsole(theirTable, 'test', stranger)).toEqual(before);
    expect(await consoleTables('test')).toEqual([]);
  });
});

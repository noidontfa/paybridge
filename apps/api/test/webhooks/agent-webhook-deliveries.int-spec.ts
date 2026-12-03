import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { v7 } from 'uuid';
import { AppModule } from '../../src/app.module.js';
import type { Mode } from '../../src/common/organization-scope.js';
import { MODE_HEADER } from '../../src/common/principal/principal.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { AGENT_OPERATION_REFUSED } from '../../src/identity/infrastructure/http/agent-endpoint.js';
import { z } from 'zod';
import {
  webhookDeliveryAttemptSchema,
  webhookDeliveryDetailSchema,
  webhookDeliveryListSchema,
} from '../contract/console/webhook-deliveries.js';
import { bearer } from '../setup/api-keys.js';
import { createOrganization } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Agent setup ticket 08: an Agent key reads the Webhook deliveries of its own
// Organization in Test Mode, and sends none (ADR 0013). Over HTTP on real
// PostgreSQL.

const DELIVERIES = '/api/agent/webhook-deliveries';

/** A delivery as an agent reads it: without the User who asked for an attempt. */
const agentDetailSchema = webhookDeliveryDetailSchema.extend({
  history: z.array(webhookDeliveryAttemptSchema.omit({ triggeredBy: true })),
});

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

let key: string;
let own: Seeded;
let live: Seeded;
let foreign: Seeded;

beforeEach(async () => {
  await resetDatabase(prisma);
  await prisma.apiKey.deleteMany();
  const organizationId = await createOrganization(prisma);
  const admin = await adminOf(organizationId);
  const stranger = await createOrganization(prisma, 'Stranger');
  const created = await admin
    .post('/internal/api-keys')
    .set(MODE_HEADER, 'test')
    .send({ label: 'Cursor dev', kind: 'AGENT' })
    .expect(201);
  key = created.body.key as string;
  own = await delivery(admin, organizationId, 'TEST');
  live = await delivery(admin, organizationId, 'LIVE');
  foreign = await delivery(await adminOf(stranger), stranger, 'TEST');
});

const adminOf = (organizationId: string) =>
  signedInHttp(app, prisma, { role: 'ORGANIZATION_ADMIN', organizationId });

interface Seeded {
  readonly id: string;
  readonly endpointId: string;
  readonly secret: string;
}

/** A new Webhook Endpoint with one failed delivery to it, as the worker leaves it. */
async function delivery(
  admin: SignedInHttp,
  organizationId: string,
  mode: Mode,
): Promise<Seeded> {
  const endpoint = await admin
    .post('/internal/webhook-endpoints')
    .set(MODE_HEADER, mode.toLowerCase())
    .send({
      url: 'https://shop.example.com/hooks',
      eventKinds: ['payment.succeeded'],
    })
    .expect(201);
  const id = v7();
  const at = new Date('2026-11-20T10:00:00.000Z');
  await prisma.webhookDelivery.create({
    data: {
      id,
      organizationId,
      mode,
      endpointId: endpoint.body.id as string,
      eventId: v7(),
      eventKind: 'payment.succeeded',
      eventCreatedAt: at,
      paymentId: v7(),
      payload: {},
      status: 'FAILED',
      attempts: 1,
      createdAt: at,
    },
  });
  await prisma.webhookDeliveryAttempt.create({
    data: {
      id: v7(),
      organizationId,
      mode,
      deliveryId: id,
      attemptedAt: at,
      succeeded: false,
      httpStatus: 500,
      durationMs: 12,
      responseBody: 'Internal error',
      error: 'HTTP 500',
    },
  });
  return {
    id,
    endpointId: endpoint.body.id as string,
    secret: endpoint.body.secret as string,
  };
}

const asAgent = (path: string) =>
  request(app.getHttpServer()).get(path).set(bearer(key));

const ids = (body: { items: { id: string }[] }) => body.items.map((i) => i.id);

describe('reading Webhook deliveries with an Agent key', () => {
  it('lists only the key’s own Organization’s Test deliveries', async () => {
    const res = await asAgent(`${DELIVERIES}?mode=live`)
      .set(MODE_HEADER, 'live')
      .set('X-Organization-Id', 'all')
      .expect(200);

    const page = webhookDeliveryListSchema.parse(res.body);
    expect(ids(page)).toEqual([own.id]);
    expect(page.items[0]).toMatchObject({
      endpoint: { id: own.endpointId, url: 'https://shop.example.com/hooks' },
      eventKind: 'payment.succeeded',
      status: 'FAILED',
      lastHttpStatus: 500,
    });
  });

  it('filters the list as the Console does, never reaching past its own', async () => {
    for (const { endpointId } of [live, foreign]) {
      const res = await asAgent(`${DELIVERIES}?endpointId=${endpointId}`);
      expect(res.body).toEqual({ items: [], nextCursor: null });
    }
    await asAgent(`${DELIVERIES}?status=NOPE`).expect(400);
  });

  it('shows a delivery with what the receiver answered', async () => {
    const res = await asAgent(`${DELIVERIES}/${own.id}`).expect(200);

    expect(agentDetailSchema.parse(res.body)).toMatchObject({
      id: own.id,
      history: [
        { httpStatus: 500, responseBody: 'Internal error', error: 'HTTP 500' },
      ],
    });
  });

  it('never returns the Webhook Endpoint’s signing secret', async () => {
    const list = await asAgent(DELIVERIES).expect(200);
    const detail = await asAgent(`${DELIVERIES}/${own.id}`).expect(200);

    expect(own.secret).toBeTruthy();
    expect(JSON.stringify([list.body, detail.body])).not.toContain(own.secret);
  });

  it('does not find a Live delivery or another Organization’s', async () => {
    for (const { id } of [live, foreign]) {
      const res = await asAgent(`${DELIVERIES}/${id}`).expect(404);
      expect(res.body.message).toBe(`Webhook delivery ${id} not found`);
    }
    await asAgent(`${DELIVERIES}/not-a-delivery`).expect(400);
  });

  it('cannot resend one: refused in plain words, and no attempt is made', async () => {
    const res = await request(app.getHttpServer())
      .post(`${DELIVERIES}/${own.id}/resend`)
      .set(bearer(key))
      .expect(403);

    expect(res.body).toMatchObject({
      code: 'FORBIDDEN',
      message: AGENT_OPERATION_REFUSED,
    });
    expect(
      await prisma.webhookDeliveryAttempt.count({
        where: { deliveryId: own.id },
      }),
    ).toBe(1);
  });
});

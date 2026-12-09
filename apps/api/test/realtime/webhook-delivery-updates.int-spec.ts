import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { RealtimePublisher } from '../../src/common/realtime/realtime-publisher.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { OutboxRelay } from '../../src/payment-core/infrastructure/queue/outbox-relay.js';
import { RedisRealtimePublisher } from '../../src/realtime/redis-realtime-publisher.js';
import { DeliverWebhook } from '../../src/webhooks/application/workers/deliver-webhook.js';
import {
  WEBHOOK_DELIVERY_OPTIONS,
  type WebhookDeliveryOptions,
} from '../../src/webhooks/infrastructure/config/delivery-options.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { DEFAULT_ORGANIZATION_ID } from '../setup/organizations.js';
import { subscribeToRealtime } from '../setup/realtime.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp, type SignedInHttp } from '../setup/users.js';

// Realtime ticket 07: the webhooks module publishes *Webhook delivery
// finished* once the write that records an attempt has committed.

const prisma = createTestPrismaClient();
const options: WebhookDeliveryOptions = {
  protection: false,
  timeoutMs: 10_000,
  responseBodyLimit: 1024,
};
let moduleRef: TestingModule;
let app: INestApplication;
let realtime: Awaited<ReturnType<typeof subscribeToRealtime>>;
let receiver: Server;
let receiverUrl: string;
let status = 200;

beforeAll(async () => {
  receiver = createServer((req, res: ServerResponse) => {
    req.resume();
    req.on('end', () => {
      res.statusCode = status;
      res.end('answer');
    });
  });
  await new Promise<void>((r) => receiver.listen(0, '127.0.0.1', r));
  receiverUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;
  moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(WEBHOOK_DELIVERY_OPTIONS)
    .useValue(options)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
  realtime = await subscribeToRealtime();
});

afterAll(async () => {
  realtime.close();
  await app.close();
  receiver.closeAllConnections();
  await new Promise((r) => receiver.close(r));
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
  status = 200;
  realtime.clear();
});

const admin = (): Promise<SignedInHttp> =>
  signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId: DEFAULT_ORGANIZATION_ID,
  });

async function registerEndpoint(http: SignedInHttp, mode = 'live') {
  const res = await http
    .post('/internal/webhook-endpoints')
    .set('X-Mode', mode)
    .send({ url: `${receiverUrl}/hook`, eventKinds: ['payment.cancelled'] })
    .expect(201);
  return res.body as { id: string };
}

/** Cancels a Payment, which queues one delivery to each subscribed endpoint. */
async function cancelledPayment(mode: 'LIVE' | 'TEST' = 'LIVE') {
  const key = await createApiKey(prisma, DEFAULT_ORGANIZATION_ID, 'Key', mode);
  const created = await request(app.getHttpServer())
    .post('/api/payments')
    .set(bearer(key))
    .send({
      amount: '150000',
      currency: 'VND',
      upstreamReference: `order-${newId()}`,
    })
    .expect(201);
  await request(app.getHttpServer())
    .post(`/api/payments/${(created.body as { id: string }).id}/cancel`)
    .set(bearer(key))
    .expect(200);
  await moduleRef.get(OutboxRelay).publishPending();
}

async function attempted(count: number) {
  await expect
    .poll(
      () =>
        prisma.webhookDelivery.count({
          where: { attempts: { gt: 0 }, lockedAt: null },
        }),
      { timeout: 10_000 },
    )
    .toBe(count);
  return prisma.webhookDelivery.findMany({ orderBy: { createdAt: 'asc' } });
}

const finished = (id: string, mode = 'LIVE') => ({
  type: 'update',
  room: `organization:${DEFAULT_ORGANIZATION_ID}:${mode}`,
  kind: 'webhook-delivery.finished',
  id,
  permission: 'webhook-deliveries:view',
});

describe('Webhook delivery finished', () => {
  it('is published when an attempt succeeds', async () => {
    await registerEndpoint(await admin());
    await cancelledPayment();

    const [delivery] = await attempted(1);

    expect(await realtime.about(delivery!.id, 1)).toEqual([
      finished(delivery!.id),
    ]);
  });

  it('is published for a Test Mode delivery to the Test room', async () => {
    await registerEndpoint(await admin(), 'test');
    await cancelledPayment('TEST');

    const [delivery] = await attempted(1);

    expect(await realtime.about(delivery!.id, 1)).toEqual([
      finished(delivery!.id, 'TEST'),
    ]);
  });

  it('is published when an attempt fails, and again for the retry', async () => {
    status = 500;
    await registerEndpoint(await admin());
    await cancelledPayment();
    const [delivery] = await attempted(1);
    expect(await realtime.about(delivery!.id, 1)).toHaveLength(1);

    await prisma.webhookDelivery.update({
      where: { id: delivery!.id },
      data: { nextAttemptAt: new Date(0) },
    });
    await moduleRef.get(DeliverWebhook).execute(delivery!.id);

    expect(await realtime.about(delivery!.id, 2)).toEqual([
      finished(delivery!.id),
      finished(delivery!.id),
    ]);
  });

  it('is published when a User resends a delivery', async () => {
    status = 500;
    await registerEndpoint(await admin());
    await cancelledPayment();
    const [delivery] = await attempted(1);
    await realtime.about(delivery!.id, 1);
    realtime.clear();
    status = 200;
    const operator = await signedInHttp(app, prisma, {
      role: 'OPERATOR',
      organizationId: DEFAULT_ORGANIZATION_ID,
    });

    await operator
      .post(`/internal/webhook-deliveries/${delivery!.id}/resend`)
      .send({})
      .expect(200);

    expect(await realtime.about(delivery!.id, 1)).toEqual([
      finished(delivery!.id),
    ]);
  });

  it('is published when a test event is sent', async () => {
    const http = await admin();
    const endpoint = await registerEndpoint(http);

    await http
      .post(`/internal/webhook-endpoints/${endpoint.id}/test`)
      .send({})
      .expect(200);

    const delivery = await prisma.webhookDelivery.findFirstOrThrow({
      where: { endpointId: endpoint.id },
    });
    expect(await realtime.about(delivery.id, 1)).toEqual([
      finished(delivery.id),
    ]);
  });

  it('is not published for a delivery that is skipped', async () => {
    await registerEndpoint(await admin());
    await cancelledPayment();
    const [delivery] = await attempted(1);
    await realtime.about(delivery!.id, 1);
    realtime.clear();

    await expect(
      moduleRef.get(DeliverWebhook).execute(delivery!.id),
    ).resolves.toBe('skipped');

    // Redis delivers in order: the next published update proves none came before it.
    moduleRef.get(RealtimePublisher).publish([
      {
        type: 'update',
        room: 'sentinel',
        kind: 'webhook-delivery.finished',
        id: 'sentinel',
      },
    ]);
    await realtime.about('sentinel', 1);
    expect(realtime.soFar(delivery!.id)).toEqual([]);
  });
});

describe('when publishing fails', () => {
  it('the delivery is still recorded and retried', async () => {
    const broken = new RedisRealtimePublisher({
      redisUrl: 'redis://127.0.0.1:1',
      channel: `unused-${newId()}`,
    });
    vi.spyOn(moduleRef.get(RealtimePublisher), 'publish').mockImplementation(
      (messages) => broken.publish(messages),
    );
    try {
      status = 500;
      await registerEndpoint(await admin());
      await cancelledPayment();

      const [delivery] = await attempted(1);

      expect(delivery).toMatchObject({ status: 'PENDING', attempts: 1 });
      expect(delivery!.nextAttemptAt).not.toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });
});

import {
  createServer,
  type AddressInfo,
  type Server,
  type Socket,
} from 'node:net';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { RealtimePublisher } from '../../src/common/realtime/realtime-publisher.js';
import { AppConfigModule } from '../../src/config/app-config.module.js';
import { PrismaModule } from '../../src/database/prisma.module.js';
import { GatewaysModule } from '../../src/gateways/gateways.module.js';
import { PaymentService } from '../../src/payment-core/application/payment.service.js';
import { ExpirePayment } from '../../src/payment-core/application/workers/expire-payment.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { GatewayManagerModule } from '../../src/payment-core/gateway-manager.module.js';
import { PaymentCoreModule } from '../../src/payment-core/payment-core.module.js';
import { RedisRealtimePublisher } from '../../src/realtime/redis-realtime-publisher.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { defaultScope } from '../setup/organizations.js';

// Realtime ticket 02: publishing is best-effort. The realtime publisher is the
// real one, pointed at a Redis that refuses connections or never answers.

const prisma = createTestPrismaClient();
const opened: TestingModule[] = [];

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(opened.splice(0).map((moduleRef) => moduleRef.close()));
});

async function coreWithRealtimeRedis(redisUrl: string) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppConfigModule,
      PrismaModule,
      GatewayManagerModule.forRoot({ imports: [GatewaysModule] }),
      PaymentCoreModule,
    ],
  })
    .overrideProvider(RealtimePublisher)
    .useValue(
      new RedisRealtimePublisher({ redisUrl, channel: `unused-${newId()}` }),
    )
    .compile();
  await moduleRef.init();
  opened.push(moduleRef);
  return {
    payments: moduleRef.get(PaymentService),
    expiry: moduleRef.get(ExpirePayment),
  };
}

function create(payments: PaymentService) {
  return payments.createPayment(defaultScope, {
    amount: '150000',
    currency: 'VND',
    upstreamReference: `order-${newId()}`,
  });
}

function warnings() {
  const warn = vi.spyOn(Logger.prototype, 'warn');
  return () => warn.mock.calls.map(([message]) => String(message));
}

describe('when publishing fails', () => {
  it('the request and the job still succeed, and each lost update is warned about with its kind and id', async () => {
    // Nothing listens on port 1: the connection is refused.
    const { payments, expiry } = await coreWithRealtimeRedis(
      'redis://127.0.0.1:1',
    );
    const warned = warnings();

    const { payment } = await create(payments);
    await prisma.payment.update({
      where: { id: payment.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await expect(expiry.execute(payment.id)).resolves.toBe('expired');

    const lost = `Realtime update payment.changed ${payment.id} not published`;
    // Two commits, two rooms each.
    await vi.waitFor(() =>
      expect(warned().filter((m) => m.includes(lost))).toHaveLength(4),
    );
  });

  it('a Redis that never answers does not hold the request up', async () => {
    const sockets: Socket[] = [];
    const silent: Server = createServer((socket) => sockets.push(socket));
    await new Promise<void>((r) => silent.listen(0, '127.0.0.1', r));
    const { port } = silent.address() as AddressInfo;
    const { payments } = await coreWithRealtimeRedis(
      `redis://127.0.0.1:${port}`,
    );
    const warned = warnings();

    const { payment } = await create(payments);

    // The request is back before the publish has been given up on.
    const lost = `Realtime update payment.changed ${payment.id} not published`;
    expect(warned().filter((m) => m.includes(lost))).toEqual([]);
    await vi.waitFor(
      () => expect(warned().filter((m) => m.includes(lost))).toHaveLength(2),
      { timeout: 10_000, interval: 100 },
    );
    for (const socket of sockets) socket.destroy();
    await new Promise((r) => silent.close(r));
  });
});

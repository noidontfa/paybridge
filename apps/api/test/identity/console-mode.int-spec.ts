import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { newId } from '../../src/payment-core/domain/ids.js';
import { PrismaTransactionRunner } from '../../src/payment-core/infrastructure/prisma/transaction-runner.js';
import type { UserRole } from '../../src/identity/domain/entities/user.js';
import {
  DEFAULT_ORGANIZATION_ID,
  defaultScope,
  testScope,
} from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp } from '../setup/users.js';

// Ticket 03 (ADR 0011): the Console's Mode toggle reaches the API as the
// `X-Mode` header. Every User may choose a Mode, because a Mode is not a
// privilege; a missing or invalid header means Live.

const prisma = createTestPrismaClient();
const repos = new PrismaTransactionRunner(prisma).repositories;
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

let liveId: string;
let testId: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  const payment = (merchantOrderId: string) => ({
    id: newId(),
    merchantOrderId,
    amount: '50000',
    currency: 'VND',
    status: 'PENDING' as const,
    expiresAt: new Date('2030-01-01T00:00:00.000Z'),
  });
  liveId = (await repos.payments.create(defaultScope, payment('order-live')))
    .id;
  testId = (await repos.payments.create(testScope, payment('order-test'))).id;
});

async function listedPaymentIds(
  role: UserRole,
  mode: string | undefined,
): Promise<string[]> {
  const http = await signedInHttp(app, prisma, { role });
  const req = http.get('/internal/payments');
  if (mode !== undefined) req.set('X-Mode', mode);
  if (role === 'SUPER_ADMIN')
    req.set('X-Organization-Id', DEFAULT_ORGANIZATION_ID);
  const res = await req.expect(200);
  return (res.body as { items: { id: string }[] }).items.map((p) => p.id);
}

describe('the Mode header', () => {
  it.each<UserRole>(['OPERATOR', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'])(
    'shows a %s only Test Payments in Test Mode',
    async (role) => {
      expect(await listedPaymentIds(role, 'test')).toEqual([testId]);
    },
  );

  it.each<UserRole>(['OPERATOR', 'ORGANIZATION_ADMIN'])(
    'shows a %s only Live Payments in Live Mode',
    async (role) => {
      expect(await listedPaymentIds(role, 'live')).toEqual([liveId]);
    },
  );

  it('accepts the Mode in any letter case', async () => {
    expect(await listedPaymentIds('OPERATOR', 'TEST')).toEqual([testId]);
  });

  it('means Live when the header is missing', async () => {
    expect(await listedPaymentIds('OPERATOR', undefined)).toEqual([liveId]);
  });

  it('means Live when the header is not a Mode', async () => {
    expect(await listedPaymentIds('OPERATOR', 'sandbox')).toEqual([liveId]);
  });

  it('does not let a Test-Mode User read a Live Payment by id', async () => {
    const http = await signedInHttp(app, prisma, { role: 'OPERATOR' });
    await http
      .get(`/internal/payments/${liveId}`)
      .set('X-Mode', 'test')
      .expect(404);
    await http
      .get(`/internal/payments/${testId}`)
      .set('X-Mode', 'test')
      .expect(200);
  });

  it('creates records in the chosen Mode only', async () => {
    const http = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
    });
    await http
      .post('/internal/webhook-endpoints')
      .set('X-Mode', 'test')
      .send({
        url: 'https://merchant.example.com/hooks',
        eventKinds: ['payment.succeeded'],
      })
      .expect(201);

    const urls = async (mode: string) =>
      (
        (
          await http
            .get('/internal/webhook-endpoints')
            .set('X-Mode', mode)
            .expect(200)
        ).body as { items: { url: string }[] }
      ).items.map((e) => e.url);
    expect(await urls('test')).toEqual(['https://merchant.example.com/hooks']);
    expect(await urls('live')).toEqual([]);
  });
});

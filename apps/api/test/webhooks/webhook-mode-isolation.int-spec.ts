import { randomUUID } from 'node:crypto';
import { ScopeMismatchError } from '../../src/common/organization-scope.js';
import { createRepositories } from '../../src/webhooks/infrastructure/prisma/repositories.js';
import { defaultScope, testScope } from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';

// ADR 0011: Webhook Endpoints and their deliveries belong to one Mode; a
// Payment Event of one Mode never reaches an endpoint of the other.

const prisma = createTestPrismaClient();
const repos = createRepositories({ db: prisma });

const admin = {
  userId: randomUUID(),
  role: 'ORGANIZATION_ADMIN' as const,
  name: 'Admin',
};

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

function liveEndpoint() {
  return repos.endpoints.create(defaultScope, {
    id: randomUUID(),
    url: 'https://shop.example.com/webhooks',
    eventKinds: ['payment.succeeded'],
    secretCiphertext: 'sealed',
    secretKeyId: 'k1',
    secretPrefix: 'whsec_ab',
    updatedBy: admin,
  });
}

const sent = {
  attemptedAt: new Date(),
  succeeded: true,
  httpStatus: 200,
  durationMs: 5,
  responseBody: null,
  error: null,
};

const delivery = (endpointId: string) => ({
  id: randomUUID(),
  endpointId,
  eventId: randomUUID(),
  eventKind: 'payment.succeeded',
  eventCreatedAt: new Date(),
  paymentId: null,
  data: {},
});

describe('Mode isolation in webhooks', () => {
  it('never lists a Live Webhook Endpoint in Test, nor the reverse', async () => {
    const live = await liveEndpoint();

    expect(await repos.endpoints.findById(testScope, live.id)).toBeNull();
    expect(
      await repos.endpoints.listSubscribed(testScope, 'payment.succeeded'),
    ).toEqual([]);
    expect(
      (
        await repos.endpoints.listSubscribed(defaultScope, 'payment.succeeded')
      ).map((e) => e.mode),
    ).toEqual(['LIVE']);
  });

  it('refuses a delivery to an endpoint of another Mode', async () => {
    const live = await liveEndpoint();

    await expect(
      repos.deliveries.createMissing(testScope, [delivery(live.id)]),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
  });

  it('refuses a test send to an endpoint of another Mode', async () => {
    const live = await liveEndpoint();

    await expect(
      repos.manualAttempts.recordTestSend(
        testScope,
        delivery(live.id),
        randomUUID(),
        sent,
        admin,
      ),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
  });

  it('refuses an attempt on a delivery of another Mode', async () => {
    const live = await liveEndpoint();
    const created = delivery(live.id);
    await repos.deliveries.createMissing(defaultScope, [created]);

    await expect(
      repos.deliveries.recordAttempt(
        testScope,
        created.id,
        randomUUID(),
        sent,
        null,
      ),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
  });
});

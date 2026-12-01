import { randomUUID } from 'node:crypto';
import { createRepositories } from '../../src/checkout/infrastructure/prisma/repositories.js';
import { ScopeMismatchError } from '../../src/common/organization-scope.js';
import { createPricingPlan } from '../setup/checkout.js';
import {
  DEFAULT_ORGANIZATION_ID,
  defaultScope,
  testScope,
} from '../setup/organizations.js';
import { resetDatabase } from '../setup/reset-db.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';

// ADR 0011: Pricing Plans, Pricing Tables and checkout sessions belong to one
// Mode; nothing in one Mode sees or points at the other.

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

const tableWith = (planIds: string[]) => ({
  id: randomUUID(),
  name: 'Plans',
  planIds,
  recommendedPlanId: null,
  mainColor: '#112233',
  theme: 'light' as const,
  language: 'en' as const,
  buttonText: 'Buy',
  updatedBy: admin,
  at: new Date(),
});

describe('Mode isolation in checkout', () => {
  it('never shows a Live Pricing Plan to a Test scope, nor the reverse', async () => {
    const live = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID);
    const test = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID, {
      mode: 'TEST',
    });

    expect(await repos.pricingPlans.findById(testScope, live)).toBeNull();
    expect(await repos.pricingPlans.findById(defaultScope, test)).toBeNull();
    expect((await repos.pricingPlans.list(testScope)).map((p) => p.id)).toEqual(
      [test],
    );
  });

  it('refuses a Pricing Table showing a Pricing Plan of another Mode', async () => {
    const live = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID);

    await expect(
      repos.pricingTables.create(testScope, tableWith([live])),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
    expect(await repos.pricingTables.list(testScope)).toEqual([]);
  });

  it('refuses a checkout session for a Pricing Plan of another Mode', async () => {
    const live = await createPricingPlan(prisma, DEFAULT_ORGANIZATION_ID);

    await expect(
      repos.checkoutSessions.create(testScope, {
        id: randomUUID(),
        sessionTokenHash: 'hash',
        pricingPlanId: live,
        customerReference: '',
        customerEmail: '',
        publishableKeyId: randomUUID(),
        paymentId: randomUUID(),
        createdAt: new Date(),
        returnContext: null,
      }),
    ).rejects.toBeInstanceOf(ScopeMismatchError);
  });
});

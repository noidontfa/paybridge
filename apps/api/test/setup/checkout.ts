import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { Mode } from '../../src/common/organization-scope.js';
import { generatePublishableKey } from '../../src/identity/application/publishable-key-secret.js';
import { DEFAULT_ORGANIZATION_ID } from './organizations.js';

/** The host page a test checkout runs on. */
export const SHOP_ORIGIN = 'https://shop.example.com';

/**
 * Inserts a Publishable Key allowing `allowedOrigins` and returns its id and
 * key, in `mode` (Live by default). `iam_` rows survive `resetDatabase`;
 * delete them in `beforeEach`.
 */
export async function createPublishableKey(
  prisma: PrismaClient,
  organizationId: string = DEFAULT_ORGANIZATION_ID,
  allowedOrigins: string[] = [SHOP_ORIGIN],
  mode: Mode = 'LIVE',
): Promise<{ id: string; key: string }> {
  const id = randomUUID();
  const key = generatePublishableKey(mode);
  await prisma.publishableKey.create({
    data: {
      id,
      organizationId,
      mode,
      label: 'Test checkout',
      key,
      allowedOrigins,
      updatedAt: new Date(),
    },
  });
  return { id, key };
}

export interface TestPricingPlan {
  readonly name?: string;
  readonly amount?: string;
  readonly allowedGatewayIds?: string[];
  readonly expiryMinutes?: number;
  readonly status?: 'ACTIVE' | 'ARCHIVED';
  readonly successUrl?: string;
  readonly cancelUrl?: string;
  /** Live by default. */
  readonly mode?: Mode;
}

/** Inserts a Pricing Plan and returns its id. */
export async function createPricingPlan(
  prisma: PrismaClient,
  organizationId: string = DEFAULT_ORGANIZATION_ID,
  plan: TestPricingPlan = {},
): Promise<string> {
  const id = randomUUID();
  await prisma.pricingPlan.create({
    data: {
      id,
      organizationId,
      mode: plan.mode ?? 'LIVE',
      name: plan.name ?? 'Pro',
      description: '',
      features: [],
      amount: plan.amount ?? '199000',
      currency: 'VND',
      allowedGatewayIds: plan.allowedGatewayIds ?? [],
      expiryMinutes: plan.expiryMinutes ?? 60,
      status: plan.status ?? 'ACTIVE',
      successUrl: plan.successUrl ?? null,
      cancelUrl: plan.cancelUrl ?? null,
      updatedByUserId: randomUUID(),
      updatedByRole: 'ORGANIZATION_ADMIN',
      updatedByName: 'Test Admin',
      updatedAt: new Date(),
    },
  });
  return id;
}

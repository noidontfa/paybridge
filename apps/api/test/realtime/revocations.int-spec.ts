import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { createOrganization } from '../setup/organizations.js';
import { subscribeToRealtime } from '../setup/realtime.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import {
  TEST_PASSWORD,
  createUser,
  signInOk,
  signedInHttp,
} from '../setup/users.js';

// Realtime ticket 08: whenever identity revokes a User's refresh tokens, or an
// Organization's, it publishes a revocation once that has committed.

const prisma = createTestPrismaClient();
let app: INestApplication;
let realtime: Awaited<ReturnType<typeof subscribeToRealtime>>;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
  realtime = await subscribeToRealtime();
});

afterAll(async () => {
  realtime.close();
  await app.close();
  await prisma.$disconnect();
});

const revoked = (userId: string) => ({ type: 'revocation', userId });

async function organizationWithAdmin() {
  const organizationId = await createOrganization(prisma, 'Revocable');
  const admin = await signedInHttp(app, prisma, {
    role: 'ORGANIZATION_ADMIN',
    organizationId,
  });
  const operator = await createUser(prisma, { organizationId });
  return { organizationId, admin, operator };
}

describe('revocation messages', () => {
  it('are published for a User whose Role changed', async () => {
    const { admin, operator } = await organizationWithAdmin();

    await admin
      .post(`/internal/users/${operator.id}/role`)
      .send({ role: 'ORGANIZATION_ADMIN' })
      .expect(200);

    expect(await realtime.revocationsOf({ userId: operator.id }, 1)).toEqual([
      revoked(operator.id),
    ]);
  });

  it('are not published when the Role stays the same', async () => {
    const { admin, operator } = await organizationWithAdmin();

    await admin
      .post(`/internal/users/${operator.id}/role`)
      .send({ role: 'OPERATOR' })
      .expect(200);

    expect(
      await realtime.settledRevocationsOf({ userId: operator.id }),
    ).toEqual([]);
  });

  it('are published for a deactivated User, and not for a reactivated one', async () => {
    const { admin, operator } = await organizationWithAdmin();

    await admin.post(`/internal/users/${operator.id}/deactivate`).expect(204);
    await admin.post(`/internal/users/${operator.id}/reactivate`).expect(204);

    expect(
      await realtime.settledRevocationsOf({ userId: operator.id }),
    ).toEqual([revoked(operator.id)]);
  });

  it('are published for a deactivated Super Admin', async () => {
    const first = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });
    const second = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });

    await first
      .post(`/internal/super-admins/${second.user.id}/deactivate`)
      .expect(204);

    expect(await realtime.revocationsOf({ userId: second.user.id }, 1)).toEqual(
      [revoked(second.user.id)],
    );
  });

  it('are published for a User who changed their password', async () => {
    const user = await createUser(prisma);
    const session = await signInOk(app, user);

    await request(app.getHttpServer())
      .post('/internal/auth/change-password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({
        currentPassword: TEST_PASSWORD,
        newPassword: 'a-brand-new-password',
        refreshToken: session.refreshToken,
      })
      .expect(204);

    expect(await realtime.revocationsOf({ userId: user.id }, 1)).toEqual([
      revoked(user.id),
    ]);
  });

  it('are not published when the password change is refused', async () => {
    const user = await createUser(prisma);
    const session = await signInOk(app, user);

    await request(app.getHttpServer())
      .post('/internal/auth/change-password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({
        currentPassword: 'not-the-password!',
        newPassword: 'x'.repeat(14),
      })
      .expect(400);

    expect(await realtime.settledRevocationsOf({ userId: user.id })).toEqual(
      [],
    );
  });

  it('are published for an Organization that is suspended, and not when it is reactivated', async () => {
    const { organizationId } = await organizationWithAdmin();
    const superAdmin = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });

    await superAdmin
      .post(`/internal/organizations/${organizationId}/suspend`)
      .expect(204);
    await superAdmin
      .post(`/internal/organizations/${organizationId}/reactivate`)
      .expect(204);

    expect(await realtime.settledRevocationsOf({ organizationId })).toEqual([
      { type: 'revocation', organizationId },
    ]);
  });
});

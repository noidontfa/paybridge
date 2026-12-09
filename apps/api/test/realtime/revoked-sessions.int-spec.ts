import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { IdentityClock } from '../../src/identity/domain/services/clock.js';
import { createOrganization } from '../setup/organizations.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import {
  createUser,
  refresh,
  signIn,
  signInOk,
  signedInHttp,
} from '../setup/users.js';

// Realtime ticket 08: what a revoked User can still do. The ticket endpoint
// looks nothing up in the database (ticket 05), so it refuses only once the
// access token has ended, at most 5 minutes after sign-in (ADR 0008).

const TICKET = '/internal/realtime/ticket';
const MINUTE = 60_000;
const START = new Date('2026-06-01T09:00:00.000Z');

const prisma = createTestPrismaClient();
let now = START;
const clock: IdentityClock = { now: () => now };
let app: INestApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdentityClock)
    .useValue(clock)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

beforeEach(() => {
  now = START;
});

const claimsOf = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString()) as Record<
    string,
    unknown
  >;

const ticketFor = (accessToken: string) =>
  request(app.getHttpServer())
    .post(TICKET)
    .set('Authorization', `Bearer ${accessToken}`);

describe('a User whose Organization is suspended', () => {
  it('cannot reconnect once their access token has ended, because no ticket is given', async () => {
    const organizationId = await createOrganization(prisma, 'Suspended');
    const user = await createUser(prisma, { organizationId });
    const session = await signInOk(app, user);
    const superAdmin = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });

    await superAdmin
      .post(`/internal/organizations/${organizationId}/suspend`)
      .expect(204);

    // The window: no lookup, so the access token still buys a ticket.
    await ticketFor(session.accessToken).expect(200);
    // After it, nothing does.
    now = new Date(START.getTime() + 6 * MINUTE);
    await ticketFor(session.accessToken).expect(401);
    await refresh(app, session.refreshToken).expect(401);
    await signIn(app, user).expect(403);
  });
});

describe('a User whose Role changed', () => {
  it('reconnects with a ticket carrying their new Role and its Permissions', async () => {
    const organizationId = await createOrganization(prisma, 'Promoted');
    const admin = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
      organizationId,
    });
    const user = await createUser(prisma, { organizationId });
    const before = await signInOk(app, user);
    const old = await ticketFor(before.accessToken).expect(200);
    expect(claimsOf(old.body.ticket as string)).toMatchObject({
      role: 'OPERATOR',
    });

    await admin
      .post(`/internal/users/${user.id}/role`)
      .send({ role: 'ORGANIZATION_ADMIN' })
      .expect(200);

    await refresh(app, before.refreshToken).expect(401);
    const after = await signInOk(app, user);
    const me = await request(app.getHttpServer())
      .get('/internal/auth/me')
      .set('Authorization', `Bearer ${after.accessToken}`)
      .expect(200);
    const fresh = await ticketFor(after.accessToken).expect(200);
    expect(claimsOf(fresh.body.ticket as string)).toMatchObject({
      sub: user.id,
      role: 'ORGANIZATION_ADMIN',
      permissions: me.body.permissions,
    });
  });
});

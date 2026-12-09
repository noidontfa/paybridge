import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { AccessTokenService } from '../../src/identity/domain/services/access-token.service.js';
import { IdentityClock } from '../../src/identity/domain/services/clock.js';
import {
  DEFAULT_ORGANIZATION_ID,
  ensureOtherOrganization,
  OTHER_ORGANIZATION_ID,
} from '../setup/organizations.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp } from '../setup/users.js';

// The Console connection ticket (ADR 0018), over HTTP. The signature and the
// JWKS are covered by token-audiences.int-spec.ts.

const NOW = new Date('2026-06-01T09:00:00.000Z');
const NOW_SECONDS = NOW.getTime() / 1000;
const TICKET = '/internal/realtime/ticket';

const prisma = createTestPrismaClient();
const clock: IdentityClock = { now: () => NOW };
let app: INestApplication;
let tokens: AccessTokenService;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdentityClock)
    .useValue(clock)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
  tokens = moduleRef.get(AccessTokenService);
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const claimsOf = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString()) as Record<
    string,
    unknown
  >;

describe('POST /internal/realtime/ticket', () => {
  it("gives a User a ticket for their own Organization and the Console's Mode, with their Permissions, and nothing else", async () => {
    const operator = await signedInHttp(app, prisma);
    const me = await operator.get('/internal/auth/me').expect(200);

    const res = await operator.post(TICKET).set('X-Mode', 'test').expect(200);

    expect(Object.keys(res.body as object)).toEqual(['ticket']);
    expect(claimsOf(res.body.ticket as string)).toEqual({
      iss: 'paybridge',
      aud: 'realtime',
      jti: expect.any(String),
      iat: NOW_SECONDS,
      exp: NOW_SECONDS + 60,
      sub: operator.user.id,
      role: 'OPERATOR',
      org: DEFAULT_ORGANIZATION_ID,
      mode: 'TEST',
      permissions: me.body.permissions,
    });
  });

  it('is for Live without a Mode, and ignores another Organization a User names', async () => {
    const admin = await signedInHttp(app, prisma, {
      role: 'ORGANIZATION_ADMIN',
    });

    const res = await admin
      .post(TICKET)
      .set('X-Organization-Id', randomUUID())
      .expect(200);

    expect(claimsOf(res.body.ticket as string)).toMatchObject({
      role: 'ORGANIZATION_ADMIN',
      org: DEFAULT_ORGANIZATION_ID,
      mode: 'LIVE',
    });
  });

  it('comes from the access token alone, with no database lookup', async () => {
    // A User, and an Organization, the database has never heard of.
    const userId = randomUUID();
    const organizationId = randomUUID();
    const accessToken = tokens.sign(
      {
        userId,
        role: 'OPERATOR',
        organizationId,
        permissions: ['payments:view'],
      },
      NOW,
    );

    const res = await request(app.getHttpServer())
      .post(TICKET)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(claimsOf(res.body.ticket as string)).toMatchObject({
      sub: userId,
      org: organizationId,
      permissions: ['payments:view'],
    });
  });

  it('needs a Super Admin to be viewing one Organization', async () => {
    const superAdmin = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });

    const res = await superAdmin
      .post(TICKET)
      .set('X-Organization-Id', 'all')
      .expect(403);
    expect(res.body.code).toBe('ORGANIZATION_REQUIRED');

    const viewing = await superAdmin
      .post(TICKET)
      .set('X-Organization-Id', DEFAULT_ORGANIZATION_ID)
      .expect(200);
    expect(claimsOf(viewing.body.ticket as string)).toMatchObject({
      role: 'SUPER_ADMIN',
      org: DEFAULT_ORGANIZATION_ID,
    });
  });

  it('gives a Super Admin a ticket for the Organization and Mode they are viewing, and a new one when they switch', async () => {
    await ensureOtherOrganization(prisma);
    const superAdmin = await signedInHttp(app, prisma, { role: 'SUPER_ADMIN' });
    const ticketFor = async (organizationId: string, mode: string) =>
      claimsOf(
        (
          await superAdmin
            .post(TICKET)
            .set('X-Organization-Id', organizationId)
            .set('X-Mode', mode)
            .expect(200)
        ).body.ticket as string,
      );

    expect(await ticketFor(DEFAULT_ORGANIZATION_ID, 'live')).toMatchObject({
      role: 'SUPER_ADMIN',
      org: DEFAULT_ORGANIZATION_ID,
      mode: 'LIVE',
    });
    expect(await ticketFor(OTHER_ORGANIZATION_ID, 'test')).toMatchObject({
      role: 'SUPER_ADMIN',
      org: OTHER_ORGANIZATION_ID,
      mode: 'TEST',
    });
  });

  it("never gives an Organization's User a ticket for another Organization", async () => {
    await ensureOtherOrganization(prisma);
    const operator = await signedInHttp(app, prisma);

    const res = await operator
      .post(TICKET)
      .set('X-Organization-Id', OTHER_ORGANIZATION_ID)
      .set('X-Mode', 'test')
      .expect(200);

    const claims = claimsOf(res.body.ticket as string);
    expect(claims.org).toBe(DEFAULT_ORGANIZATION_ID);
    expect(claims.org).not.toBe(OTHER_ORGANIZATION_ID);
  });

  it('is refused without an access token, even with a ticket', async () => {
    const operator = await signedInHttp(app, prisma);
    const { body } = await operator.post(TICKET).expect(200);

    await request(app.getHttpServer()).post(TICKET).expect(401);
    await request(app.getHttpServer())
      .post(TICKET)
      .set('Authorization', `Bearer ${body.ticket as string}`)
      .expect(401);
  });
});

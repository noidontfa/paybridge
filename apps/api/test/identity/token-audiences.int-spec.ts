import {
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
  type JsonWebKeyInput,
} from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { AccessTokenService } from '../../src/identity/domain/services/access-token.service.js';
import { IdentityClock } from '../../src/identity/domain/services/clock.js';
import { ConnectionTicketSigner } from '../../src/identity/port/index.js';
import { Es256AccessTokenService } from '../../src/identity/infrastructure/crypto/es256-access-token.service.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { createUser, signInOk } from '../setup/users.js';

// Login tokens and connection tickets share one ES256 key and are told apart
// by `aud` (ADR 0018). A ticket must never work as a login token.

const NOW = new Date('2026-06-01T09:00:00.000Z');
const NOW_SECONDS = NOW.getTime() / 1000;

// The app signs with a key the test holds, so the test can also sign tokens
// the app no longer (or never did) issue.
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const tokens = new Es256AccessTokenService(
  privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
);

const prisma = createTestPrismaClient();
const clock: IdentityClock = { now: () => NOW };
let moduleRef: TestingModule;
let app: INestApplication;
let tickets: ConnectionTicketSigner;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdentityClock)
    .useValue(clock)
    .overrideProvider(AccessTokenService)
    .useValue(tokens)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
  tickets = moduleRef.get(ConnectionTicketSigner);
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const me = (token: string) =>
  request(app.getHttpServer())
    .get('/internal/auth/me')
    .set('Authorization', `Bearer ${token}`);

const decode = (part: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<
    string,
    unknown
  >;
const claimsOf = (jwt: string) => decode(jwt.split('.')[1]!);

/** A token signed with the app's own key, carrying exactly these claims. */
function signedByTheApi(claims: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({
    alg: 'ES256',
    typ: 'JWT',
    kid: tokens.jwks().keys[0]!.kid,
  });
  const signed = `${header}.${encode(claims)}`;
  const signature = sign('sha256', Buffer.from(signed), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signed}.${signature.toString('base64url')}`;
}

/** The claims of a login token as issued before `aud` was added. */
async function loginClaimsWithoutAudience() {
  const user = await createUser(prisma);
  return {
    iss: 'paybridge',
    sub: user.id,
    role: 'OPERATOR',
    org: user.organizationId,
    permissions: ['payments:view'],
    iat: NOW_SECONDS,
    exp: NOW_SECONDS + 300,
  };
}

describe('login tokens', () => {
  it('are signed for the API', async () => {
    const { accessToken } = await signInOk(app, await createUser(prisma));

    expect(claimsOf(accessToken).aud).toBe('api');
    await me(accessToken).expect(200);
  });

  it('are still accepted without `aud`, as issued before this change', async () => {
    await me(signedByTheApi(await loginClaimsWithoutAudience())).expect(200);
  });

  it('are accepted with `aud: "api"`', async () => {
    const claims = await loginClaimsWithoutAudience();

    await me(signedByTheApi({ ...claims, aud: 'api' })).expect(200);
  });

  it.each([
    ['"realtime"', 'realtime'],
    ['another service', 'billing'],
    ['empty', ''],
    ['null', null],
    ['a list, even one naming the API', ['api']],
  ])('are refused when `aud` is %s', async (_, aud) => {
    const claims = await loginClaimsWithoutAudience();

    const res = await me(signedByTheApi({ ...claims, aud })).expect(401);

    expect(res.body.code).toBe('UNAUTHENTICATED');
  });
});

/**
 * Reads a token as the realtime app will: against the JWKS the API publishes,
 * with the key its header names. Throws when the signature does not verify.
 */
async function readWithPublishedKeys(jwt: string) {
  const [header, payload, signature] = jwt.split('.') as [
    string,
    string,
    string,
  ];
  const res = await request(app.getHttpServer())
    .get('/.well-known/jwks.json')
    .expect(200);
  const { alg, kid } = decode(header);
  const jwk = (
    res.body.keys as (JsonWebKeyInput['key'] & { kid: string })[]
  ).find((key) => key.kid === kid);
  expect(alg).toBe('ES256');
  const valid = verify(
    'sha256',
    Buffer.from(`${header}.${payload}`),
    {
      key: createPublicKey({ key: jwk!, format: 'jwk' }),
      dsaEncoding: 'ieee-p1363',
    },
    Buffer.from(signature, 'base64url'),
  );
  expect(valid).toBe(true);
  return decode(payload);
}

const consoleTicket = {
  userId: '0197a000-0000-7000-8000-000000000001',
  role: 'ORGANIZATION_ADMIN',
  organizationId: '0197a000-0000-7000-8000-000000000002',
  mode: 'TEST',
  permissions: ['payments:view', 'webhook-deliveries:view'],
} as const;

const checkoutTicket = {
  paymentId: '0197a000-0000-7000-8000-000000000003',
  organizationId: '0197a000-0000-7000-8000-000000000002',
  mode: 'LIVE',
} as const;

describe('connection tickets', () => {
  it('for the Console name the User, Role, Organization, Mode and Permissions, for 60 seconds', async () => {
    const ticket = tickets.signConsoleTicket(consoleTicket, NOW);

    expect(await readWithPublishedKeys(ticket)).toEqual({
      iss: 'paybridge',
      aud: 'realtime',
      jti: expect.any(String),
      iat: NOW_SECONDS,
      exp: NOW_SECONDS + 60,
      sub: consoleTicket.userId,
      role: 'ORGANIZATION_ADMIN',
      org: consoleTicket.organizationId,
      mode: 'TEST',
      permissions: ['payments:view', 'webhook-deliveries:view'],
    });
  });

  it('for Checkout name the Payment, Organization and Mode, for 60 seconds', async () => {
    const ticket = tickets.signCheckoutTicket(checkoutTicket, NOW);

    expect(await readWithPublishedKeys(ticket)).toEqual({
      iss: 'paybridge',
      aud: 'realtime',
      jti: expect.any(String),
      iat: NOW_SECONDS,
      exp: NOW_SECONDS + 60,
      payment: checkoutTicket.paymentId,
      org: checkoutTicket.organizationId,
      mode: 'LIVE',
    });
  });

  it('each carry their own `jti`', () => {
    const ids = [
      tickets.signConsoleTicket(consoleTicket, NOW),
      tickets.signConsoleTicket(consoleTicket, NOW),
      tickets.signCheckoutTicket(checkoutTicket, NOW),
      tickets.signCheckoutTicket(checkoutTicket, NOW),
    ].map((ticket) => claimsOf(ticket).jti);

    expect(new Set(ids).size).toBe(4);
  });

  it('for the Console are refused as login tokens by the API', async () => {
    const user = await createUser(prisma);
    const ticket = tickets.signConsoleTicket(
      {
        userId: user.id,
        role: 'OPERATOR',
        organizationId: user.organizationId!,
        mode: 'LIVE',
        permissions: ['payments:view'],
      },
      NOW,
    );

    const res = await me(ticket).expect(401);

    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('for Checkout are refused as login tokens by the API', async () => {
    await me(tickets.signCheckoutTicket(checkoutTicket, NOW)).expect(401);
  });
});

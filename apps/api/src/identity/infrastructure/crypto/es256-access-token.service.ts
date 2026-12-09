import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign,
  verify,
  type KeyObject,
} from 'node:crypto';
import {
  TICKET_AUDIENCE,
  TICKET_ISSUER,
  TICKET_LIFETIME_SECONDS,
  type CheckoutTicketClaims,
  type ConsoleTicketClaims,
} from '@paybridge/realtime/contract';
import { ACCESS_TOKEN_TTL_MS } from '../../domain/entities/refresh-token.js';
import { PERMISSIONS, type Permission } from '../../domain/permissions.js';
import { USER_ROLES, type UserRole } from '../../domain/entities/user.js';
import {
  AccessTokenService,
  type AccessClaims,
  type JsonWebKeySet,
} from '../../domain/services/access-token.service.js';
import type {
  CheckoutTicket,
  ConnectionTicketSigner,
  ConsoleTicket,
} from '../../domain/services/connection-ticket-signer.js';

export const TOKEN_ISSUER = 'paybridge';
/** The `aud` of a login token: the only audience the API accepts. */
const API_AUDIENCE = 'api';

const encode = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const thumbprint = (key: KeyObject): string => {
  const jwk = key.export({ format: 'jwk' });
  // RFC 7638 thumbprint as the key id.
  return createHash('sha256')
    .update(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y }))
    .digest('base64url');
};

const epochSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

/** The claims both kinds of connection ticket carry. */
function ticketClaims(now: Date) {
  const iat = epochSeconds(now);
  return {
    iss: TICKET_ISSUER,
    aud: TICKET_AUDIENCE,
    jti: randomUUID(),
    iat,
    exp: iat + TICKET_LIFETIME_SECONDS,
  } as const;
}

const unescapePem = (pem: string): string => pem.replace(/\\n/g, '\n');

/**
 * Access JWTs and connection tickets, signed with ES256 (ADR 0008, 0018).
 * Anyone holding the published public keys (the JWKS) can verify one; no
 * lookup is needed.
 *
 * Rotation: sign with the current key and keep the previous public keys as
 * retired keys. Tokens carry their `kid`, so tokens signed before the
 * rotation still verify (and are published in the JWKS) until the retired
 * key is dropped, after the access-token lifetime.
 */
export class Es256AccessTokenService
  extends AccessTokenService
  implements ConnectionTicketSigner
{
  private readonly privateKey: KeyObject;
  private readonly kid: string;
  /** Verification keys by `kid`: the current key first, then the retired ones. */
  private readonly verificationKeys = new Map<string, KeyObject>();

  /**
   * `privatePem`: a PKCS#8 PEM EC (P-256) key; omitted => a fresh key (dev,
   * tests). `retiredPublicPems`: public keys (SPKI PEM) of earlier signing keys.
   */
  constructor(privatePem?: string, retiredPublicPems: readonly string[] = []) {
    super();
    let publicKey: KeyObject;
    if (privatePem) {
      this.privateKey = createPrivateKey(unescapePem(privatePem));
      publicKey = createPublicKey(this.privateKey);
    } else {
      const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      this.privateKey = pair.privateKey;
      publicKey = pair.publicKey;
    }
    this.kid = thumbprint(publicKey);
    this.verificationKeys.set(this.kid, publicKey);
    for (const pem of retiredPublicPems) {
      const retired = createPublicKey(unescapePem(pem));
      this.verificationKeys.set(thumbprint(retired), retired);
    }
  }

  sign(claims: AccessClaims, now: Date): string {
    const iat = epochSeconds(now);
    return this.signJwt({
      iss: TOKEN_ISSUER,
      aud: API_AUDIENCE,
      sub: claims.userId,
      role: claims.role,
      ...(claims.organizationId && { org: claims.organizationId }),
      permissions: claims.permissions,
      iat,
      exp: iat + Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
    });
  }

  signConsoleTicket(ticket: ConsoleTicket, now: Date): string {
    const claims: ConsoleTicketClaims = {
      ...ticketClaims(now),
      sub: ticket.userId,
      role: ticket.role,
      org: ticket.organizationId,
      mode: ticket.mode,
      permissions: ticket.permissions,
    };
    return this.signJwt(claims);
  }

  signCheckoutTicket(ticket: CheckoutTicket, now: Date): string {
    const claims: CheckoutTicketClaims = {
      ...ticketClaims(now),
      payment: ticket.paymentId,
      org: ticket.organizationId,
      mode: ticket.mode,
    };
    return this.signJwt(claims);
  }

  private signJwt(claims: object): string {
    const header = encode({ alg: 'ES256', typ: 'JWT', kid: this.kid });
    const payload = encode(claims);
    const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
      key: this.privateKey,
      dsaEncoding: 'ieee-p1363',
    });
    return `${header}.${payload}.${signature.toString('base64url')}`;
  }

  verify(token: string, now: Date): AccessClaims | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts as [string, string, string];
    try {
      const head = JSON.parse(
        Buffer.from(header, 'base64url').toString('utf8'),
      ) as { alg?: unknown; kid?: unknown };
      const key =
        typeof head.kid === 'string'
          ? this.verificationKeys.get(head.kid)
          : undefined;
      if (head.alg !== 'ES256' || !key) return null;
      const valid = verify(
        'sha256',
        Buffer.from(`${header}.${payload}`),
        { key, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url'),
      );
      if (!valid) return null;
      const body = JSON.parse(
        Buffer.from(payload, 'base64url').toString('utf8'),
      ) as Record<string, unknown>;
      if (
        body.iss !== TOKEN_ISSUER ||
        // The same key signs connection tickets (ADR 0018), so a token for
        // any other audience is not a login token. One with no `aud` was
        // issued before `aud` was added.
        (body.aud !== undefined && body.aud !== API_AUDIENCE) ||
        typeof body.exp !== 'number' ||
        now.getTime() >= body.exp * 1000 ||
        typeof body.sub !== 'string' ||
        !USER_ROLES.includes(body.role as UserRole) ||
        !Array.isArray(body.permissions)
      ) {
        return null;
      }
      return {
        userId: body.sub,
        role: body.role as UserRole,
        organizationId: typeof body.org === 'string' ? body.org : null,
        permissions: body.permissions.filter((p): p is Permission =>
          PERMISSIONS.includes(p as Permission),
        ),
      };
    } catch {
      return null;
    }
  }

  jwks(): JsonWebKeySet {
    return {
      keys: [...this.verificationKeys].map(([kid, key]) => ({
        ...key.export({ format: 'jwk' }),
        kid,
        alg: 'ES256',
        use: 'sig',
      })),
    };
  }
}

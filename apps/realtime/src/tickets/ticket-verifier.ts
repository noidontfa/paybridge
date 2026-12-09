import { verify } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  TICKET_AUDIENCE,
  TICKET_ISSUER,
  type ConnectionTicketClaims,
} from '@paybridge/realtime/contract';
import { z } from 'zod';
import type { Refusal } from './refusal.js';
import { SigningKeys } from './signing-keys.js';
import { UsedTickets } from './used-tickets.js';

export type Verdict =
  { readonly claims: ConnectionTicketClaims } | { readonly refusal: Refusal };

const headerSchema = z.object({ alg: z.literal('ES256'), kid: z.string() });

const common = {
  iss: z.literal(TICKET_ISSUER),
  aud: z.literal(TICKET_AUDIENCE),
  jti: z.string().min(1),
  iat: z.number(),
  exp: z.number(),
  org: z.string().min(1),
  mode: z.enum(['LIVE', 'TEST']),
};
const claimsSchema = z.union([
  // First: only a Checkout ticket names a Payment.
  z.object({ ...common, payment: z.string().min(1) }),
  z.object({
    ...common,
    sub: z.string().min(1),
    role: z.string(),
    permissions: z.array(z.string()),
  }),
]) satisfies z.ZodType<ConnectionTicketClaims>;

/** A part of a JWT, or undefined when it cannot be read. */
function decode(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Decides, without asking the API, whether a ticket opens a connection. A
 * ticket that passes is used up.
 */
@Injectable()
export class TicketVerifier {
  constructor(
    @Inject(SigningKeys) private readonly keys: SigningKeys,
    @Inject(UsedTickets) private readonly used: UsedTickets,
  ) {}

  /** Rejects when Redis cannot say whether the ticket was already used. */
  async verify(ticket: string): Promise<Verdict> {
    const payload = await this.signedPayload(ticket);
    if (payload === undefined) return { refusal: 'badSignature' };

    // The same key signs login tokens (ADR 0018).
    if ((payload as { aud?: unknown } | null)?.aud !== TICKET_AUDIENCE) {
      return { refusal: 'wrongAudience' };
    }
    const parsed = claimsSchema.safeParse(payload);
    // Signed by the API, but not as a connection ticket.
    if (!parsed.success) return { refusal: 'badSignature' };
    const claims = parsed.data;
    if (Date.now() >= claims.exp * 1000) return { refusal: 'ticketExpired' };
    if (!(await this.used.claim(claims))) return { refusal: 'ticketReused' };
    return { claims };
  }

  /** What the ticket says, if a published key signed it. */
  private async signedPayload(ticket: string): Promise<unknown> {
    const parts = ticket.split('.');
    if (parts.length !== 3) return undefined;
    const [header, payload, signature] = parts as [string, string, string];
    const head = headerSchema.safeParse(decode(header));
    if (!head.success) return undefined;
    const key = await this.keys.find(head.data.kid);
    if (!key) return undefined;
    const valid = verify(
      'sha256',
      Buffer.from(`${header}.${payload}`),
      { key, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    );
    return valid ? decode(payload) : undefined;
  }
}

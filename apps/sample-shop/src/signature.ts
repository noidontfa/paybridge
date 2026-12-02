import { createHmac, timingSafeEqual } from 'node:crypto';

// Checks a Webhook's `paybridge-signature` header:
//   t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">[,v1=…]
//
// Why each rule:
// - Sign over the raw body, byte for byte as received: re-serialised JSON may
//   differ, and then nothing matches.
// - Refuse timestamps more than five minutes away, so a captured delivery
//   cannot be replayed later.
// - Several `v1=` values may be sent while a signing secret is rotated; one
//   match is enough.
// - Compare in constant time, so the answer's timing leaks nothing.

const TOLERANCE_S = 5 * 60;

export type Verification = { ok: true } | { ok: false; reason: string };

export function verifySignature(
  secret: string,
  header: string | undefined,
  body: string,
  now: Date,
): Verification {
  const parts = (header ?? '').split(',');
  const t = parts.find((p) => p.startsWith('t='))?.slice(2);
  if (!t || !/^\d+$/.test(t)) return { ok: false, reason: 'no timestamp' };
  if (Math.abs(now.getTime() / 1000 - Number(t)) > TOLERANCE_S) {
    return { ok: false, reason: 'timestamp outside the five-minute tolerance' };
  }
  const expected = createHmac('sha256', secret).update(`${t}.${body}`).digest();
  const matches = parts
    .filter((p) => p.startsWith('v1='))
    .some((p) => {
      const given = Buffer.from(p.slice(3), 'hex');
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
  return matches ? { ok: true } : { ok: false, reason: 'no signature matches' };
}

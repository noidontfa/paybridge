import { createHmac } from 'node:crypto';
import { verifySignature } from './signature.js';

// Signatures built by hand from the documented scheme:
// `paybridge-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`.

const SECRET = 'whsec_pb_test_secret';
const BODY = '{"id":"evt_1","type":"payment.succeeded"}';
const NOW = new Date('2026-12-01T10:00:00Z');
const T = NOW.getTime() / 1000;

const sign = (secret: string, t: number, body: string) =>
  `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

describe('verifySignature', () => {
  it('accepts a signature made with the secret over the raw body', () => {
    expect(verifySignature(SECRET, sign(SECRET, T, BODY), BODY, NOW)).toEqual({ ok: true });
  });

  it('accepts when any one of several v1 signatures matches (secret rotation)', () => {
    const header = `${sign('whsec_pb_old', T, BODY)},v1=${sign(SECRET, T, BODY).split('v1=')[1]}`;
    expect(verifySignature(SECRET, header, BODY, NOW).ok).toBe(true);
  });

  it('refuses a signature made with another secret', () => {
    expect(verifySignature(SECRET, sign('whsec_pb_other', T, BODY), BODY, NOW)).toEqual({
      ok: false,
      reason: 'no signature matches',
    });
  });

  it('refuses a body changed after signing', () => {
    expect(verifySignature(SECRET, sign(SECRET, T, BODY), BODY.replace('evt_1', 'evt_2'), NOW).ok).toBe(false);
  });

  it('refuses a timestamp older than five minutes', () => {
    const stale = T - 5 * 60 - 1;
    expect(verifySignature(SECRET, sign(SECRET, stale, BODY), BODY, NOW)).toEqual({
      ok: false,
      reason: 'timestamp outside the five-minute tolerance',
    });
  });

  it('accepts a timestamp exactly five minutes old', () => {
    expect(verifySignature(SECRET, sign(SECRET, T - 5 * 60, BODY), BODY, NOW).ok).toBe(true);
  });

  it('refuses a missing header', () => {
    expect(verifySignature(SECRET, undefined, BODY, NOW)).toEqual({ ok: false, reason: 'no timestamp' });
  });

  it('refuses a header without a v1 signature', () => {
    expect(verifySignature(SECRET, `t=${T}`, BODY, NOW)).toEqual({ ok: false, reason: 'no signature matches' });
  });
});

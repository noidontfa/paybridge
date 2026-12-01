import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * HMAC-SHA256 over a Callback's raw body, hex encoded: how the fake plugin
 * and the Test Gateway sign the Callbacks they send and verify the ones they
 * receive.
 */
export function signBody(secret: string, rawBody: Uint8Array): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** Whether `signature` is `signBody(secret, rawBody)`, compared in constant time. */
export function verifyBody(
  secret: string,
  rawBody: Uint8Array,
  signature: string,
): boolean {
  const expected = Buffer.from(signBody(secret, rawBody));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

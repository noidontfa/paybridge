import { CLOSE_CODES } from '@paybridge/realtime/contract';

/** Why a socket may not connect: the close code, and the words for the logs. */
export const REFUSALS = {
  originRefused: 'origin not allowed',
  authTimeout: 'no auth message in time',
  invalidAuthMessage: 'not an auth message',
  badSignature: 'bad signature',
  wrongAudience: 'wrong audience',
  ticketExpired: 'ticket expired',
  ticketReused: 'ticket already used',
} as const satisfies Partial<Record<keyof typeof CLOSE_CODES, string>>;

export type Refusal = keyof typeof REFUSALS;

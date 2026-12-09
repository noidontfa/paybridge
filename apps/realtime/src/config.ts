import { DEFAULT_REALTIME_CHANNEL } from '@paybridge/realtime/contract';
import { z } from 'zod';

export const DEFAULT_PORT = 9996;

export interface RealtimeConfig {
  readonly port: number;
  readonly redisUrl: string;
  /** The Redis channel the API publishes on. */
  readonly channel: string;
  /** The API's `/.well-known/jwks.json`. */
  readonly jwksUrl: string;
  /** The origins of the pages that may connect: Console and checkout. */
  readonly allowedOrigins: readonly string[];
  /** How long a socket may take to send its ticket. */
  readonly authTimeoutMs?: number;
  /** The longest a socket lives once accepted. Default 1 hour. */
  readonly socketLifetimeMs?: number;
  /** How often every socket is pinged. Default 30 seconds. */
  readonly pingIntervalMs?: number;
  /** The least time between two fetches of the JWKS for an unknown key. */
  readonly jwksRefetchIntervalMs?: number;
  /** How long to wait before trying again to load the JWKS at startup. */
  readonly jwksRetryMs?: number;
}

const isOrigin = (value: string): boolean =>
  URL.canParse(value) && new URL(value).origin === value.replace(/\/$/, '');

const envSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65_535).default(DEFAULT_PORT),
  REDIS_URL: z
    .string()
    .regex(/^rediss?:\/\//, 'must be a Redis connection string'),
  REALTIME_CHANNEL: z.string().optional(),
  API_JWKS_URL: z.url({ protocol: /^https?$/ }),
  ALLOWED_ORIGINS: z
    .string()
    .transform((list) =>
      list
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(
          z
            .string()
            .refine(
              isOrigin,
              'must be origins, such as https://app.example.com',
            )
            .transform((origin) => new URL(origin).origin),
        )
        .min(1),
    ),
});

/** The app's configuration from its environment. Throws when it is invalid. */
export function loadConfig(
  env: Record<string, string | undefined>,
): RealtimeConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return {
    port: parsed.data.PORT,
    redisUrl: parsed.data.REDIS_URL,
    channel: parsed.data.REALTIME_CHANNEL || DEFAULT_REALTIME_CHANNEL,
    jwksUrl: parsed.data.API_JWKS_URL,
    allowedOrigins: parsed.data.ALLOWED_ORIGINS,
  };
}

export const REALTIME_CONFIG = Symbol('RealtimeConfig');

import {
  createPublicKey,
  type JsonWebKeyInput,
  type KeyObject,
} from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { REALTIME_CONFIG, type RealtimeConfig } from '../config.js';

const FETCH_TIMEOUT_MS = 3_000;
const DEFAULT_REFETCH_INTERVAL_MS = 10_000;
const DEFAULT_RETRY_MS = 2_000;

/**
 * The API's public keys, by `kid`: fetched at startup, and again when a ticket
 * names a key that is not here, so that a rotated key needs no deploy.
 */
@Injectable()
export class SigningKeys implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SigningKeys.name);
  private keys = new Map<string, KeyObject>();
  private fetching: Promise<void> | null = null;
  private lastRefetchAt = -Infinity;
  private retry: NodeJS.Timeout | undefined;
  private stopped = false;
  /** Whether the JWKS has been read at least once. */
  loaded = false;

  constructor(
    @Inject(REALTIME_CONFIG) private readonly config: RealtimeConfig,
  ) {}

  onModuleInit(): void {
    void this.load();
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.retry);
  }

  async find(kid: string): Promise<KeyObject | undefined> {
    const known = this.keys.get(kid);
    if (known) return known;
    if (!this.fetching) {
      // Anyone can name an unknown key, so the API is not asked every time.
      const interval =
        this.config.jwksRefetchIntervalMs ?? DEFAULT_REFETCH_INTERVAL_MS;
      if (performance.now() - this.lastRefetchAt < interval) return undefined;
      this.lastRefetchAt = performance.now();
    }
    await this.fetchKeys();
    return this.keys.get(kid);
  }

  /** Until the first success: an instance cannot take traffic without keys. */
  private async load(): Promise<void> {
    await this.fetchKeys();
    if (this.loaded || this.stopped) return;
    this.retry = setTimeout(
      () => void this.load(),
      this.config.jwksRetryMs ?? DEFAULT_RETRY_MS,
    );
  }

  /** Never rejects. A failed fetch keeps the keys already here. */
  private fetchKeys(): Promise<void> {
    this.fetching ??= this.read()
      .then((keys) => {
        this.keys = keys;
        this.loaded = true;
      })
      .catch((error: unknown) => {
        this.logger.warn(`JWKS not loaded: ${String(error)}`);
      })
      .finally(() => {
        this.fetching = null;
      });
    return this.fetching;
  }

  private async read(): Promise<Map<string, KeyObject>> {
    const response = await fetch(this.config.jwksUrl, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { keys } = (await response.json()) as {
      keys: (JsonWebKeyInput['key'] & { kid: string })[];
    };
    return new Map(
      keys.map((jwk) => [
        jwk.kid,
        createPublicKey({ key: jwk, format: 'jwk' }),
      ]),
    );
  }
}

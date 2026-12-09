import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  TICKET_LIFETIME_SECONDS,
  type ConnectionTicketClaims,
} from '@paybridge/realtime/contract';
import { Redis } from 'ioredis';
import { REALTIME_CONFIG, type RealtimeConfig } from '../config.js';

const CLAIM_TIMEOUT_MS = 2_000;

/** The tickets that have opened a connection, shared by every instance. */
@Injectable()
export class UsedTickets implements OnModuleDestroy {
  private readonly logger = new Logger(UsedTickets.name);
  private readonly redis: Redis;

  constructor(@Inject(REALTIME_CONFIG) config: RealtimeConfig) {
    this.redis = new Redis(config.redisUrl, {
      maxRetriesPerRequest: 0,
      commandTimeout: CLAIM_TIMEOUT_MS,
    });
    this.redis.on('error', (error) => this.logger.debug(String(error)));
  }

  /** True once per ticket. Remembered for as long as it could still be used. */
  async claim({ jti, exp }: ConnectionTicketClaims): Promise<boolean> {
    const seconds = Math.max(
      TICKET_LIFETIME_SECONDS,
      Math.ceil(exp - Date.now() / 1000),
    );
    const set = await this.redis.set(
      `paybridge:realtime:ticket:${jti}`,
      '1',
      'EX',
      seconds,
      'NX',
    );
    return set === 'OK';
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}

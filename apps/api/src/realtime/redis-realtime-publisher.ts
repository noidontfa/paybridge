import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { RealtimeChannelMessage } from '@paybridge/realtime/contract';
import { Redis } from 'ioredis';
import { RealtimePublisher } from '../common/realtime/realtime-publisher.js';

const PUBLISH_TIMEOUT_MS = 2_000;

export interface RealtimeRedisOptions {
  readonly redisUrl: string;
  readonly channel: string;
}

/** `PUBLISH`es each message as JSON on the realtime channel. */
@Injectable()
export class RedisRealtimePublisher
  extends RealtimePublisher
  implements OnModuleDestroy
{
  private readonly logger = new Logger(RedisRealtimePublisher.name);
  private readonly redis: Redis;
  private readonly channel: string;

  constructor(options: RealtimeRedisOptions) {
    super();
    this.channel = options.channel;
    this.redis = new Redis(options.redisUrl, {
      lazyConnect: true,
      // Never retried: what cannot be sent now fails at the next failed
      // connect, and an unanswered PUBLISH is not sent again.
      maxRetriesPerRequest: 0,
      autoResendUnfulfilledCommands: false,
      // A Redis that stops answering must not pile up waiting messages.
      commandTimeout: PUBLISH_TIMEOUT_MS,
    });
    // Every lost message is warned about below; without a listener ioredis
    // would also print each failed reconnect.
    this.redis.on('error', (error) => this.logger.debug(String(error)));
  }

  publish(messages: readonly RealtimeChannelMessage[]): void {
    for (const message of messages) {
      this.redis
        .publish(this.channel, JSON.stringify(message))
        .catch((error: unknown) => {
          this.logger.warn(
            `Realtime ${describe(message)} not published: ${String(error)}`,
          );
        });
    }
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}

function describe(message: RealtimeChannelMessage): string {
  if (message.type === 'update') {
    return `update ${message.kind} ${message.id}`;
  }
  return 'userId' in message
    ? `revocation of User ${message.userId}`
    : `revocation of Organization ${message.organizationId}`;
}

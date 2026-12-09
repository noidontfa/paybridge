import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { RealtimeChannelMessage } from '@paybridge/realtime/contract';
import { Redis } from 'ioredis';
import { REALTIME_CONFIG, type RealtimeConfig } from '../config.js';
import { OpenSockets } from '../sockets/open-sockets.js';
import { Rooms } from '../sockets/rooms.js';

/**
 * Hears everything the API publishes and hands it to this instance's sockets.
 * Every instance does, so the API need not know how many there are.
 */
@Injectable()
export class ChannelSubscription implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChannelSubscription.name);
  private redis: Redis | undefined;
  /** Whether updates published now would be heard. */
  up = false;

  constructor(
    @Inject(REALTIME_CONFIG) private readonly config: RealtimeConfig,
    @Inject(Rooms) private readonly rooms: Rooms,
    @Inject(OpenSockets) private readonly openSockets: OpenSockets,
  ) {}

  onModuleInit(): void {
    const { redisUrl, channel } = this.config;
    // Subscribed by hand on every connect, so that `up` says when Redis has
    // confirmed it.
    const redis = new Redis(redisUrl, { autoResubscribe: false });
    this.redis = redis;
    redis.on('ready', () => {
      redis.subscribe(channel).then(
        () => {
          this.up = true;
        },
        (error: unknown) =>
          this.logger.error(`Not subscribed: ${String(error)}`),
      );
    });
    redis.on('close', () => {
      if (this.up) this.logger.warn('Redis subscription lost');
      this.up = false;
    });
    redis.on('error', (error) => this.logger.debug(String(error)));
    redis.on('message', (_channel: string, raw: string) => this.receive(raw));
  }

  onModuleDestroy(): void {
    this.up = false;
    this.redis?.disconnect();
  }

  private receive(raw: string): void {
    try {
      const message = JSON.parse(raw) as RealtimeChannelMessage;
      if (message.type === 'update') this.rooms.deliver(message);
      else if (message.type === 'revocation') this.openSockets.revoke(message);
    } catch (error) {
      this.logger.warn(`Unreadable message on the channel: ${String(error)}`);
    }
  }
}

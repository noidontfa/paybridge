import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RealtimePublisher } from '../common/realtime/realtime-publisher.js';
import type { Env } from '../config/env.schema.js';
import { RedisRealtimePublisher } from './redis-realtime-publisher.js';

/**
 * Provides `RealtimePublisher` over Redis. A module whose writes raise
 * Realtime Updates imports it; they all share one connection.
 */
@Module({
  providers: [
    {
      provide: RealtimePublisher,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new RedisRealtimePublisher({
          redisUrl: config.get('REDIS_URL', { infer: true }),
          channel: config.get('REALTIME_CHANNEL', { infer: true }),
        }),
    },
  ],
  exports: [RealtimePublisher],
})
export class RealtimeModule {}

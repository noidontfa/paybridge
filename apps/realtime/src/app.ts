import 'reflect-metadata';
import { Module, type DynamicModule, type LoggerService } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';
import { REALTIME_CONFIG, type RealtimeConfig } from './config.js';
import { HealthController } from './health.controller.js';
import { ChannelSubscription } from './redis/channel-subscription.js';
import { RealtimeGateway } from './sockets/realtime.gateway.js';
import { OpenSockets } from './sockets/open-sockets.js';
import { Rooms } from './sockets/rooms.js';
import { SigningKeys } from './tickets/signing-keys.js';
import { TicketVerifier } from './tickets/ticket-verifier.js';
import { UsedTickets } from './tickets/used-tickets.js';

/** A ticket is well under this; nothing else is ever sent. */
const MAX_MESSAGE_BYTES = 16 * 1024;

@Module({})
class RealtimeAppModule {
  static with(config: RealtimeConfig): DynamicModule {
    return {
      module: RealtimeAppModule,
      controllers: [HealthController],
      providers: [
        { provide: REALTIME_CONFIG, useValue: config },
        SigningKeys,
        UsedTickets,
        TicketVerifier,
        Rooms,
        OpenSockets,
        ChannelSubscription,
        RealtimeGateway,
      ],
    };
  }
}

export interface RealtimeAppOptions {
  /** Where the app logs; `false` for nowhere. */
  readonly logger?: LoggerService | false;
}

/** The realtime app, ready to `listen`. */
export async function createRealtimeApp(
  config: RealtimeConfig,
  options: RealtimeAppOptions = {},
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    RealtimeAppModule.with(config),
    { abortOnError: false, ...options },
  );
  app.disable('x-powered-by');
  app.useWebSocketAdapter(
    new WsAdapter(app, {
      maxPayload: MAX_MESSAGE_BYTES,
      // Sockets are told 1001 on shutdown, so their pages reconnect elsewhere.
      gracefulShutdown: true,
      gracePeriod: 1_000,
    }),
  );
  return app;
}

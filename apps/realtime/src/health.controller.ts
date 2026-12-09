import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ChannelSubscription } from './redis/channel-subscription.js';
import { SigningKeys } from './tickets/signing-keys.js';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(ChannelSubscription)
    private readonly subscription: ChannelSubscription,
    @Inject(SigningKeys) private readonly keys: SigningKeys,
  ) {}

  /** Readiness: whether this instance can take sockets. */
  @Get()
  ready() {
    const checks = {
      redis: this.subscription.up ? 'up' : 'down',
      jwks: this.keys.loaded ? 'loaded' : 'missing',
    };
    if (!this.subscription.up || !this.keys.loaded) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks });
    }
    return { status: 'ok', checks };
  }
}

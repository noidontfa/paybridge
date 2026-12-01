import { Inject, Injectable } from '@nestjs/common';
import { CheckoutPayments } from '../../../payment-core/port/payments.js';
import { LiveGateways } from '../../domain/services/live-gateways.js';

/** Asks Payment Core which Modes a gateway's factory declares. */
@Injectable()
export class CoreLiveGateways extends LiveGateways {
  constructor(
    @Inject(CheckoutPayments) private readonly payments: CheckoutPayments,
  ) {
    super();
  }

  runsInLive(gatewayId: string): boolean {
    return this.payments.runsInLive(gatewayId);
  }
}

/**
 * Which PaymentGateways can run in Live. Gateways are Payment Core's, so the
 * answer comes through its public port; a Pricing Plan copied into Live drops
 * the ones that cannot (the Test Gateway).
 */
export abstract class LiveGateways {
  abstract runsInLive(gatewayId: string): boolean;
}

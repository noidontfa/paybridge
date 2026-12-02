// Part of Payment Core's public surface for other modules: the status of an
// Organization's Test Gateway Connection. Import `PaymentCoreModule` from here
// to get `ReadTestGatewayStatus` injected.
export { PaymentCoreModule } from '../payment-core.module.js';
export {
  ReadTestGatewayStatus,
  type TestGatewayStatus,
} from '../application/use-cases/read-test-gateway-status.js';
export { TEST_GATEWAY_ID } from './test-gateway.js';

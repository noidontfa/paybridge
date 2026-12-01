import {
  describeGatewayContract,
  type ContractOutcome,
  type GatewayContractRegistration,
} from '../../../test/contract/payment-gateway.contract.js';
import type { NormalizedStatus } from '../../payment-core/port/index.js';
import { TestGatewayPlugin } from './test-gateway.plugin.js';
import { InMemoryTestGatewayLedger } from './in-memory-test-gateway-ledger.js';

const SIMULATOR_URL = 'https://checkout.paybridge.example';

/** A ledger whose next read or write fails, as an unreachable database does. */
class FlakyLedger extends InMemoryTestGatewayLedger {
  failNext: 'read' | 'write' | null = null;

  override async open(...args: Parameters<InMemoryTestGatewayLedger['open']>) {
    if (this.failNext === 'write') throw new Error('connection reset');
    return super.open(...args);
  }

  override async find(attemptKey: string) {
    if (this.failNext === 'read') throw new Error('connection reset');
    return super.find(attemptKey);
  }
}

class ContractTestGateway extends TestGatewayPlugin {
  constructor(
    readonly flakyLedger: FlakyLedger,
    secret = 'connection-secret',
  ) {
    super({ secret, ledger: flakyLedger, simulatorUrl: SIMULATOR_URL });
  }
}

/**
 * The Test Gateway's "provider" is its ledger: the outcome a tester chose for
 * each attempt. Each situation records that outcome, then reads it back
 * through `query` or receives it as the signed Callback PayBridge sends.
 */
function outcome(
  situation: string,
  status: NormalizedStatus,
): ContractOutcome<ContractTestGateway> {
  return {
    situation,
    expected: status,
    arrangeQuery: async (plugin, { attemptKey, amount }) => {
      await plugin.settle({ attemptKey, status, amount });
    },
    callback: async (plugin, { attemptKey, amount }) => {
      await plugin.initiate({
        attemptKey,
        amount,
        currency: 'VND',
        expiresAt: new Date('2026-11-24T10:30:00.000Z'),
        returnUrl: 'https://merchant.example/return',
        description: 'Contract suite order',
      });
      return plugin.settle({ attemptKey, status, amount });
    },
  };
}

const registration: GatewayContractRegistration<ContractTestGateway> = {
  name: 'Test Gateway',
  create: () => new ContractTestGateway(new FlakyLedger()),
  outcomes: [
    outcome('the tester has not chosen yet, or left it pending', 'PENDING'),
    outcome('the tester chose paid', 'SUCCEEDED'),
    outcome('the tester chose declined', 'FAILED'),
    outcome('the tester reported an unclear status', 'REQUIRES_REVIEW'),
  ],
  errors: [
    {
      situation: 'the attempt key was already used for another Amount',
      operation: 'initiate',
      category: 'GatewayRejected',
      arrange: async (plugin, { attemptKey }) => {
        await plugin.flakyLedger.open({
          attemptKey,
          amount: '1',
          returnUrl: null,
        });
      },
    },
    {
      situation: 'the ledger cannot be read',
      operation: 'query',
      category: 'GatewayUnavailable',
      arrange: (plugin) => {
        plugin.flakyLedger.failNext = 'read';
      },
    },
    {
      situation: 'the ledger write fails',
      operation: 'initiate',
      category: 'OutcomeUnknown',
      arrange: (plugin) => {
        plugin.flakyLedger.failNext = 'write';
      },
    },
    {
      situation: 'the attempt was never started at the Test Gateway',
      operation: 'query',
      category: 'NotFound',
      arrange: (plugin) => {
        plugin.flakyLedger.forget();
      },
    },
  ],
  invalidCallbacks: [
    {
      problem: "signed with another Gateway Connection's secret",
      build: async (plugin, { attemptKey, amount }) => {
        const other = new ContractTestGateway(
          plugin.flakyLedger,
          'other-secret',
        );
        return other.settle({ attemptKey, status: 'SUCCEEDED', amount });
      },
    },
    {
      problem: 'no signature header',
      build: async (plugin, { attemptKey, amount }) => ({
        ...(await plugin.settle({ attemptKey, status: 'SUCCEEDED', amount })),
        headers: { 'content-type': 'application/json' },
      }),
    },
  ],
};

describeGatewayContract(registration);

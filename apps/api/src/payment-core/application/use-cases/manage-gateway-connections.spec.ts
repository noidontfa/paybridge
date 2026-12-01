import { organizationScope } from '../../domain/value-objects/organization-scope.js';
import { GatewayModeNotSupportedError } from '../../domain/errors.js';
import type { CredentialCipher } from '../../domain/services/credential-cipher.js';
import type { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import { fixedPlugin } from '../../port/gateway-plugin-factory.js';
import type { PaymentGateway } from '../../port/index.js';
import { GatewayManager } from '../gateway-manager.js';
import { ManageGatewayConnections } from './manage-gateway-connections.js';

const ORG = '00000000-0000-7000-8000-000000000001';

function plugin(gatewayId: string): PaymentGateway {
  return {
    gatewayId,
    capabilities: { supportsCancel: false },
    initiate: vi.fn(),
    query: vi.fn(),
    parseCallback: vi.fn(),
  };
}

describe('ManageGatewayConnections in a Mode the gateway does not support', () => {
  const create = vi.fn(
    (_scope: unknown, row: { id: string; gatewayId: string }) =>
      Promise.resolve({
        ...row,
        organizationId: ORG,
        mode: 'LIVE' as const,
        credentialsCiphertext: null,
        credentialsKeyId: null,
        credentialsVersion: 1,
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
  );
  const runner = {
    repositories: { gatewayConnections: { create } },
  } as unknown as TransactionRunner;
  const manager = new GatewayManager([
    fixedPlugin(plugin('live-only'), ['live']),
    fixedPlugin(plugin('test-only'), ['test']),
  ]);
  const connections = new ManageGatewayConnections(
    runner,
    manager,
    {} as CredentialCipher,
  );

  beforeEach(() => create.mockClear());

  it('refuses to connect it and stores nothing', async () => {
    await expect(
      connections.create(organizationScope(ORG, 'TEST'), {
        gatewayId: 'live-only',
      }),
    ).rejects.toBeInstanceOf(GatewayModeNotSupportedError);
    await expect(
      connections.create(organizationScope(ORG, 'LIVE'), {
        gatewayId: 'test-only',
      }),
    ).rejects.toThrow('Gateway "test-only" cannot be connected in Live Mode');
    expect(create).not.toHaveBeenCalled();
  });

  it('connects it in a Mode it supports', async () => {
    await expect(
      connections.create(organizationScope(ORG, 'LIVE'), {
        gatewayId: 'live-only',
      }),
    ).resolves.toMatchObject({ gatewayId: 'live-only' });
    expect(create).toHaveBeenCalledTimes(1);
  });
});

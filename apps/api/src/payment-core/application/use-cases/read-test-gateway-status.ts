import { Inject, Injectable } from '@nestjs/common';
import type { OrganizationScope } from '../../domain/value-objects/organization-scope.js';
import { TEST_GATEWAY_ID } from '../../port/test-gateway.js';
import { ManageGatewayConnections } from './manage-gateway-connections.js';

export type TestGatewayStatus = 'ENABLED' | 'DISABLED' | 'NOT_CONNECTED';

/**
 * Whether the scope's Organization can pay through the Test Gateway: the
 * status of that one Gateway Connection and nothing else about it. A Live
 * scope has none (ADR 0012).
 */
@Injectable()
export class ReadTestGatewayStatus {
  constructor(
    @Inject(ManageGatewayConnections)
    private readonly connections: ManageGatewayConnections,
  ) {}

  async execute(scope: OrganizationScope): Promise<TestGatewayStatus> {
    const connection = (await this.connections.list(scope)).find(
      (c) => c.gatewayId === TEST_GATEWAY_ID,
    );
    if (!connection) return 'NOT_CONNECTED';
    return connection.enabled ? 'ENABLED' : 'DISABLED';
  }
}

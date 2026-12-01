import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { OrganizationProvisioner } from '../../../identity/port/index.js';
import { GatewayConnectionExistsError } from '../../domain/errors.js';
import { CredentialCipher } from '../../domain/services/credential-cipher.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import {
  ALL_ORGANIZATIONS,
  organizationScope,
  scopeOfRow,
} from '../../domain/value-objects/organization-scope.js';
import { TEST_GATEWAY_ID } from '../../port/index.js';
import { GatewayManager } from '../gateway-manager.js';
import { ManageGatewayConnections } from './manage-gateway-connections.js';

/**
 * Gives every Organization its Test Gateway Connection (ADR 0012): enabled,
 * in Test Mode, with a secret PayBridge generates. A new Organization gets it
 * when created; the migration inserts one for every Organization that existed
 * before, and `sealMissingSecrets` (run when the API starts) generates the
 * secrets SQL could not.
 */
@Injectable()
export class ProvisionTestGateway
  extends OrganizationProvisioner
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(ProvisionTestGateway.name);

  constructor(
    @Inject(ManageGatewayConnections)
    private readonly connections: ManageGatewayConnections,
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(GatewayManager) private readonly gateways: GatewayManager,
    @Inject(CredentialCipher) private readonly cipher: CredentialCipher,
  ) {
    super();
  }

  /** A new Organization (Identity calls this once it is created). */
  provision(organizationId: string): Promise<void> {
    return this.forOrganization(organizationId);
  }

  /** Connections the migration created get their secrets before any request. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.sealMissingSecrets();
    } catch (error) {
      this.logger.error(
        `Could not generate Test Gateway secrets: ${String(error)}`,
      );
    }
  }

  /** Connects the Organization's Test Gateway; does nothing if it is connected. */
  async forOrganization(organizationId: string): Promise<void> {
    try {
      await this.connections.create(organizationScope(organizationId, 'TEST'), {
        gatewayId: TEST_GATEWAY_ID,
      });
    } catch (error) {
      if (!(error instanceof GatewayConnectionExistsError)) throw error;
    }
  }

  /** Seals a generated secret into every Test Gateway Connection without one. */
  async sealMissingSecrets(): Promise<number> {
    const repo = this.runner.repositories.gatewayConnections;
    let sealed = 0;
    for (const row of await repo.list(ALL_ORGANIZATIONS)) {
      if (row.gatewayId !== TEST_GATEWAY_ID || row.credentialsCiphertext) {
        continue;
      }
      const credentials = this.gateways.generateCredentials(TEST_GATEWAY_ID);
      await repo.replaceCredentials(
        scopeOfRow(row),
        row.id,
        this.cipher.encrypt(JSON.stringify(credentials)),
      );
      sealed += 1;
    }
    if (sealed > 0) {
      this.logger.log(
        `Generated secrets for ${sealed} Test Gateway Connections`,
      );
    }
    return sealed;
  }
}

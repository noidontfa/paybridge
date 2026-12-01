import { Inject, Injectable } from '@nestjs/common';
import {
  GatewayDisabledError,
  GatewayNotConnectedError,
} from '../domain/errors.js';
import type { GatewayConnection } from '../domain/entities/gateway-connection.js';
import { DEFAULT_ORGANIZATION_ID } from '../../identity/port/index.js';
import {
  publicModeOf,
  type OrganizationScope,
} from '../domain/value-objects/organization-scope.js';
import { GatewayManager } from './gateway-manager.js';
import { CredentialCipher } from '../domain/services/credential-cipher.js';
import { TransactionRunner } from '../domain/repositories/transaction-runner.js';
import type { PaymentGateway } from '../port/index.js';

/**
 * Finds the Gateway Plugin instance that acts for one Organization, in one
 * Mode, on one gateway: built from that scope's Gateway Connection, with its
 * decrypted credentials (ADR 0007).
 */
@Injectable()
export class ConnectionPlugins {
  constructor(
    @Inject(GatewayManager) private readonly gateways: GatewayManager,
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(CredentialCipher) private readonly cipher: CredentialCipher,
  ) {}

  /**
   * For a new PaymentTransaction: the Organization must hold an enabled
   * Gateway Connection for the gateway.
   */
  async forStart(
    scope: OrganizationScope,
    gatewayId: string,
  ): Promise<PaymentGateway> {
    const connection = await this.find(scope, gatewayId);
    if (!connection) throw new GatewayNotConnectedError(gatewayId);
    if (!connection.enabled) throw new GatewayDisabledError(gatewayId);
    return this.forConnection(connection);
  }

  /**
   * For everything after the start (re-queries, reconciliation, expiry,
   * cancels, Refunds): works on a disabled connection too. An Organization
   * without a connection has no account to act for: never the deployment's
   * own credentials (ADR 0007).
   */
  async forExisting(
    scope: OrganizationScope,
    gatewayId: string,
  ): Promise<PaymentGateway> {
    const connection = await this.find(scope, gatewayId);
    if (!connection) throw new GatewayNotConnectedError(gatewayId);
    return this.forConnection(connection);
  }

  /**
   * The legacy callback route only (`POST /webhooks/:gatewayId`): the default
   * Organization, in Live, may still verify with the deployment's own credentials until
   * it has a Gateway Connection. No other Organization falls back.
   */
  async forLegacyCallback(
    scope: OrganizationScope,
    gatewayId: string,
  ): Promise<PaymentGateway> {
    const connection = await this.find(scope, gatewayId);
    if (connection) return this.forConnection(connection);
    if (
      scope.organizationId !== DEFAULT_ORGANIZATION_ID ||
      scope.mode !== 'LIVE'
    ) {
      throw new GatewayNotConnectedError(gatewayId);
    }
    return this.gateways.resolve(gatewayId);
  }

  private find(
    scope: OrganizationScope,
    gatewayId: string,
  ): Promise<GatewayConnection | null> {
    return this.runner.repositories.gatewayConnections.findByGateway(
      scope,
      gatewayId,
    );
  }

  /**
   * The instance acting for this connection, whether or not it is enabled,
   * built for the connection's Mode.
   */
  forConnection(connection: GatewayConnection): PaymentGateway {
    const { credentialsCiphertext, credentialsKeyId } = connection;
    const credentials =
      credentialsCiphertext && credentialsKeyId
        ? (JSON.parse(
            this.cipher.decrypt({
              ciphertext: credentialsCiphertext,
              keyId: credentialsKeyId,
            }),
          ) as unknown)
        : null;
    return this.gateways.resolveForConnection(connection.gatewayId, {
      id: connection.id,
      mode: publicModeOf(connection.mode),
      credentialsVersion: connection.credentialsVersion,
      credentials,
    });
  }
}

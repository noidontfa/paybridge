import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_ORGANIZATION_ID } from '../../../identity/port/index.js';
import {
  GatewayConnectionExistsError,
  InvalidGatewayCredentialsError,
} from '../../domain/errors.js';
import { organizationScope } from '../../domain/value-objects/organization-scope.js';
import { ManageGatewayConnections } from './manage-gateway-connections.js';

export interface EnvStripeAccount {
  readonly secretKey: string;
  readonly webhookSecret: string;
  readonly publishableKey: string;
}

/**
 * `invalid`: the account does not pass the Live Stripe credential schema
 * (a `sk_test_`/`rk_test_` key belongs to a Test Gateway Connection).
 */
export type ImportEnvStripeResult =
  'created' | 'exists' | 'not-configured' | 'invalid';

/**
 * One-off migration step: copies the env-configured Stripe account into the
 * default Organization's Live Stripe Gateway Connection, encrypted (the env
 * account predates Modes, so it is Live). It goes through the same checks as
 * a connection an Organization Admin makes, so Stripe test keys are refused.
 * Never replaces an existing connection.
 */
@Injectable()
export class ImportEnvStripeAccount {
  constructor(
    @Inject(ManageGatewayConnections)
    private readonly connections: ManageGatewayConnections,
  ) {}

  async execute(
    account: EnvStripeAccount | undefined,
  ): Promise<ImportEnvStripeResult> {
    if (!account) return 'not-configured';
    try {
      await this.connections.create(
        organizationScope(DEFAULT_ORGANIZATION_ID, 'LIVE'),
        {
          gatewayId: 'stripe',
          credentials: {
            secretKey: account.secretKey,
            webhookSecret: account.webhookSecret,
            publishableKey: account.publishableKey,
          },
        },
      );
      return 'created';
    } catch (error) {
      if (error instanceof GatewayConnectionExistsError) return 'exists';
      if (error instanceof InvalidGatewayCredentialsError) return 'invalid';
      throw error;
    }
  }
}

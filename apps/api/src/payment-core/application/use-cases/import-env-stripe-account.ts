import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_ORGANIZATION_ID } from '../../../identity/port/index.js';
import { newId } from '../../domain/ids.js';
import { organizationScope } from '../../domain/value-objects/organization-scope.js';
import { CredentialCipher } from '../../domain/services/credential-cipher.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';

export interface EnvStripeAccount {
  readonly secretKey: string;
  readonly webhookSecret: string;
  readonly publishableKey: string;
}

export type ImportEnvStripeResult = 'created' | 'exists' | 'not-configured';

/**
 * One-off migration step: copies the env-configured Stripe account into the
 * default Organization's Live Stripe Gateway Connection, encrypted (the env
 * account predates Modes, so it is Live). Never replaces
 * an existing connection.
 */
@Injectable()
export class ImportEnvStripeAccount {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(CredentialCipher) private readonly cipher: CredentialCipher,
  ) {}

  async execute(
    account: EnvStripeAccount | undefined,
  ): Promise<ImportEnvStripeResult> {
    if (!account) return 'not-configured';
    const repo = this.runner.repositories.gatewayConnections;
    const scope = organizationScope(DEFAULT_ORGANIZATION_ID, 'LIVE');
    if (await repo.findByGateway(scope, 'stripe')) return 'exists';
    const sealed = this.cipher.encrypt(
      JSON.stringify({
        secretKey: account.secretKey,
        webhookSecret: account.webhookSecret,
        publishableKey: account.publishableKey,
      }),
    );
    await repo.create(scope, {
      id: newId(),
      gatewayId: 'stripe',
      credentialsCiphertext: sealed.ciphertext,
      credentialsKeyId: sealed.keyId,
    });
    return 'created';
  }
}

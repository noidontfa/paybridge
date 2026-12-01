import { Inject, Injectable } from '@nestjs/common';
import { TransactionRunner } from '../domain/repositories/transaction-runner.js';
import {
  ALL_ORGANIZATIONS,
  type OrganizationScope,
} from '../domain/value-objects/organization-scope.js';
import {
  TestGatewayLedger,
  type TestGatewayEntry,
  type TestGatewayOpening,
  type TestGatewayOutcomeRecord,
} from '../port/index.js';

/**
 * Payment Core's side of the `TestGatewayLedger` port: the Test Gateway's
 * records live in a Core table, and the plugin never sees it. Each record is
 * kept in its attempt's Organization and Mode, which Core looks up from the
 * Attempt Key; only Test Mode attempts have one.
 */
@Injectable()
export class CoreTestGatewayLedger extends TestGatewayLedger {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
  ) {
    super();
  }

  async open(opening: TestGatewayOpening): Promise<TestGatewayEntry> {
    const scope = await this.scopeOf(opening.attemptKey);
    if (!scope) {
      throw new Error(
        `No Test Mode attempt ${opening.attemptKey} for the Test Gateway`,
      );
    }
    return this.repo.open(scope, opening);
  }

  async find(attemptKey: string): Promise<TestGatewayEntry | null> {
    const scope = await this.scopeOf(attemptKey);
    return scope ? this.repo.find(scope, attemptKey) : null;
  }

  async record(outcome: TestGatewayOutcomeRecord): Promise<void> {
    const scope = await this.scopeOf(outcome.attemptKey);
    if (!scope) {
      throw new Error(
        `No Test Mode attempt ${outcome.attemptKey} for the Test Gateway`,
      );
    }
    await this.repo.record(scope, outcome);
  }

  private get repo() {
    return this.runner.repositories.testGatewayAttempts;
  }

  /** The attempt's own scope, when it is a Test Mode attempt. */
  private async scopeOf(attemptKey: string): Promise<OrganizationScope | null> {
    const scope = await this.repo.findAttemptScope(
      ALL_ORGANIZATIONS,
      attemptKey.toLowerCase(),
    );
    return scope?.mode === 'TEST' ? scope : null;
  }
}

import {
  TestGatewayLedger,
  type TestGatewayEntry,
  type TestGatewayOpening,
  type TestGatewayOutcomeRecord,
} from '../../payment-core/port/index.js';

/** The Test Gateway's ledger in memory, for unit and contract tests. */
export class InMemoryTestGatewayLedger extends TestGatewayLedger {
  private readonly entries = new Map<string, TestGatewayEntry>();

  async open(opening: TestGatewayOpening): Promise<TestGatewayEntry> {
    const existing = this.entries.get(opening.attemptKey);
    if (existing?.amount != null) return existing;
    const opened: TestGatewayEntry = {
      status: 'PENDING',
      paidAmount: null,
      ...existing,
      ...opening,
    };
    this.entries.set(opening.attemptKey, opened);
    return opened;
  }

  async find(attemptKey: string): Promise<TestGatewayEntry | null> {
    return this.entries.get(attemptKey) ?? null;
  }

  async record(outcome: TestGatewayOutcomeRecord): Promise<void> {
    const existing = this.entries.get(outcome.attemptKey);
    this.entries.set(outcome.attemptKey, {
      amount: null,
      returnUrl: null,
      ...existing,
      ...outcome,
    });
  }

  /** Forgets every attempt, as a provider that never saw them. */
  forget(): void {
    this.entries.clear();
  }
}

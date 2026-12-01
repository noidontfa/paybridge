import type { NormalizedStatus } from '../../payment-core/port/index.js';

/** One attempt as the Test Gateway knows it: started, then given an outcome. */
export interface TestGatewayEntry {
  readonly attemptKey: string;
  /** The Amount asked for at `initiate`; null when only an outcome was recorded. */
  readonly amount: string | null;
  readonly returnUrl: string | null;
  /** The outcome the tester chose; PENDING until then. */
  readonly status: NormalizedStatus;
  /** The Amount the outcome reports as paid, or null. */
  readonly paidAmount: string | null;
}

/**
 * The Test Gateway's own records: its stand-in for a provider's database.
 * Attempt keys are unique across Organizations and Modes, so it is keyed by
 * attempt key alone.
 */
export abstract class TestGatewayLedger {
  /** Starts an attempt; an attempt already started keeps its record, which is returned. */
  abstract open(entry: {
    attemptKey: string;
    amount: string;
    returnUrl: string | null;
  }): Promise<TestGatewayEntry>;

  abstract find(attemptKey: string): Promise<TestGatewayEntry | null>;

  /** Records the outcome, replacing an earlier one (a late payment after a decline). */
  abstract record(outcome: {
    attemptKey: string;
    status: NormalizedStatus;
    paidAmount: string | null;
  }): Promise<void>;
}

/** The ledger in memory, for unit and contract tests. */
export class InMemoryTestGatewayLedger extends TestGatewayLedger {
  private readonly entries = new Map<string, TestGatewayEntry>();

  async open(entry: {
    attemptKey: string;
    amount: string;
    returnUrl: string | null;
  }): Promise<TestGatewayEntry> {
    const existing = this.entries.get(entry.attemptKey);
    if (existing?.amount != null) return existing;
    const opened: TestGatewayEntry = {
      status: 'PENDING',
      paidAmount: null,
      ...existing,
      ...entry,
    };
    this.entries.set(entry.attemptKey, opened);
    return opened;
  }

  async find(attemptKey: string): Promise<TestGatewayEntry | null> {
    return this.entries.get(attemptKey) ?? null;
  }

  async record(outcome: {
    attemptKey: string;
    status: NormalizedStatus;
    paidAmount: string | null;
  }): Promise<void> {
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

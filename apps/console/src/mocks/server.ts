import 'server-only';
import { setupServer } from 'msw/node';
import { getEnvironment } from '@/lib/environment';
import { createModeHandlers } from './handlers';
import { isMockModeEnabled } from './mode';
import { seedAgentPricingPlan } from './pricing-plans';
import { createSeededStore, SEED_NOW } from './seed';
import { MockStore } from './store';

// Next may load this module more than once (instrumentation and route bundles),
// so the single store and server live on globalThis.
const GLOBAL_KEY = Symbol.for('paybridge.console.mock-api');
interface MockApiState {
  stores: Record<'live' | 'test', MockStore>;
  close: () => void;
}

/**
 * Starts MSW in Node over the seeded store when mock mode is on. It intercepts
 * the BFF's outgoing calls to the API base URL, so the browser code and the
 * BFF code are the same whether mocks are on or not. Idempotent.
 *
 * Live holds the seeded sample data; Test starts empty, as a new
 * Organization's Test Mode does, so switching Modes shows the difference.
 * The exception is one Pricing Plan an agent created: agents act in Test only.
 */
export function startMockApiIfEnabled(env: Record<string, string | undefined> = process.env): void {
  if (!isMockModeEnabled(env)) return;
  const registry = globalThis as Record<symbol, MockApiState | undefined>;
  if (registry[GLOBAL_KEY]) return;

  const stores = { live: createSeededStore(), test: new MockStore(SEED_NOW) };
  seedAgentPricingPlan(stores.test);
  const server = setupServer(...createModeHandlers({ baseUrl: getEnvironment(env).apiBaseUrl, stores }));
  server.listen({ onUnhandledFrame: 'bypass' });
  registry[GLOBAL_KEY] = { stores, close: () => server.close() };
}

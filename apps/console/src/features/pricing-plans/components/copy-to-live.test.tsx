import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperatorProvider } from '@/features/auth/components/operator-provider';
import type { Operator } from '@/features/auth/utils/operator';
import { ModeProvider } from '@/features/mode/components/mode-provider';
import type { Mode } from '@/features/mode/utils/mode';
import { PricingTableEditorScreen } from '@/features/pricing-tables/components/pricing-table-editor';
import { createHandlers } from '@/mocks/handlers';
import { seedPricingPlans } from '@/mocks/pricing-plans';
import { seedPricingTables } from '@/mocks/pricing-tables';
import { MockStore } from '@/mocks/store';
import { PricingPlanEditorScreen } from './pricing-plan-editor';

// "Copy to Live" (ADR 0011): shown in Test Mode only, it copies a Test Pricing
// Plan or Pricing Table into Live. The handlers serve the Test store and copy
// into the Live one, as the API does.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const NOW = new Date('2026-11-25T03:00:00.000Z');
const test = new MockStore(NOW);
const live = new MockStore(NOW);
const server = setupServer(...createHandlers({ baseUrl: '*/api/bff', store: test, liveStore: live }));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  seedPricingPlans(test);
  seedPricingTables(test);
});
afterEach(() => {
  server.resetHandlers();
  for (const store of [test, live]) {
    store.pricingPlans.length = 0;
    store.pricingTables.length = 0;
  }
});
afterAll(() => server.close());

const admin: Operator = { id: 'u', name: 'Ana', permissions: ['pricing:view', 'pricing:manage'] };
const operator: Operator = { id: 'o', name: 'Olu', permissions: ['pricing:view'] };

function renderIn(mode: Mode, as: Operator, ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OperatorProvider operator={as}>
        <ModeProvider mode={mode}>{ui}</ModeProvider>
      </OperatorProvider>
    </QueryClientProvider>,
  );
}

describe('Copy to Live on a Pricing Plan', () => {
  it('copies a Test Pricing Plan into Live, leaving out the Test Gateway', async () => {
    test.pricingPlans.find((p) => p.id === 'plan-pro')!.allowedGatewayIds = ['test', 'fake'];
    const user = userEvent.setup();
    renderIn('test', admin, <PricingPlanEditorScreen id="plan-pro" />);

    const section = await screen.findByRole('region', { name: 'Copy to Live' });
    await user.click(within(section).getByRole('button', { name: 'Copy to Live' }));

    expect(await within(section).findByRole('status')).toHaveTextContent('Copied to Live');
    expect(live.pricingPlans).toHaveLength(1);
    expect(live.pricingPlans[0]).toMatchObject({ name: 'Pro', amount: '299000', allowedGatewayIds: ['fake'] });
    expect(live.pricingPlans[0]!.id).not.toBe('plan-pro');
  });

  it('is not offered in Live Mode', async () => {
    renderIn('live', admin, <PricingPlanEditorScreen id="plan-pro" />);
    await screen.findByRole('form', { name: 'Pricing Plan' });
    expect(screen.queryByRole('button', { name: 'Copy to Live' })).not.toBeInTheDocument();
  });

  it('is not offered to an Operator', async () => {
    renderIn('test', operator, <PricingPlanEditorScreen id="plan-pro" />);
    await screen.findByRole('form', { name: 'Pricing Plan' });
    expect(screen.queryByRole('button', { name: 'Copy to Live' })).not.toBeInTheDocument();
  });
});

describe('Copy to Live on a Pricing Table', () => {
  it('copies the Pricing Table and its Pricing Plans into Live', async () => {
    const user = userEvent.setup();
    renderIn('test', admin, <PricingTableEditorScreen id="table-home" />);

    const section = await screen.findByRole('region', { name: 'Copy to Live' });
    await user.click(within(section).getByRole('button', { name: 'Copy to Live' }));

    expect(await within(section).findByRole('status')).toHaveTextContent('Copied to Live');
    expect(live.pricingTables).toHaveLength(1);
    expect(live.pricingPlans.map((p) => p.name).sort()).toEqual(['Basic', 'Legacy Starter', 'Pro']);
    const [table] = live.pricingTables;
    expect(table!.planIds).toEqual(['Basic', 'Pro', 'Legacy Starter'].map((name) => live.pricingPlans.find((p) => p.name === name)!.id));
  });

  it('is not offered in Live Mode', async () => {
    renderIn('live', admin, <PricingTableEditorScreen id="table-home" />);
    await screen.findByRole('form', { name: 'Pricing Table' });
    expect(screen.queryByRole('button', { name: 'Copy to Live' })).not.toBeInTheDocument();
  });
});

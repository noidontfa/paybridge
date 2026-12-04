import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperatorProvider } from '@/features/auth/components/operator-provider';
import type { Operator } from '@/features/auth/utils/operator';
import { createHandlers } from '@/mocks/handlers';
import { seedPricingPlans } from '@/mocks/pricing-plans';
import { MockStore } from '@/mocks/store';
import { NewPricingPlanScreen, PricingPlanEditorScreen } from './pricing-plan-editor';
import { PricingPlansScreen } from './pricing-plans-screen';
import { PricingPlanViewScreen } from './pricing-plan-view';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const store = new MockStore(new Date('2026-11-25T03:00:00.000Z'));
const server = setupServer(...createHandlers({ baseUrl: '*/api/bff', store }));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => seedPricingPlans(store));
afterEach(() => {
  server.resetHandlers();
  store.pricingPlans.length = 0;
});
afterAll(() => server.close());

function renderWith(operator: Operator, ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OperatorProvider operator={operator}>{ui}</OperatorProvider>
    </QueryClientProvider>,
  );
}
const admin: Operator = { id: 'u', name: 'Ana', permissions: ['pricing:view', 'pricing:manage'] };
const operator: Operator = { id: 'o', name: 'Olu', permissions: ['pricing:view'] };

describe('Pricing Plans for an Operator', () => {
  it('lists them without the New Pricing Plan link', async () => {
    renderWith(operator, <PricingPlansScreen />);
    expect(await screen.findByRole('link', { name: 'Pro' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New Pricing Plan' })).not.toBeInTheDocument();
  });

  it('shows a Pricing Plan read-only', async () => {
    renderWith(operator, <PricingPlanEditorScreen id="plan-pro" />);
    const form = await screen.findByRole('form', { name: 'Pricing Plan' });
    expect(within(form).getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive…' })).not.toBeInTheDocument();
  });
});

describe('creating a Pricing Plan', () => {
  it('has the Create button above the fields', async () => {
    renderWith(admin, <NewPricingPlanScreen />);
    const form = await screen.findByRole('form', { name: 'Pricing Plan' });
    const create = within(form).getByRole('button', { name: 'Create Pricing Plan' });
    expect(create.compareDocumentPosition(within(form).getByLabelText('Name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('editing a Pricing Plan', () => {
  it('has Save changes above the fields, and saves from there', async () => {
    const user = userEvent.setup();
    renderWith(admin, <PricingPlanEditorScreen id="plan-pro" />);
    const form = await screen.findByRole('form', { name: 'Pricing Plan' });
    const save = within(form).getByRole('button', { name: 'Save changes' });
    expect(save.compareDocumentPosition(within(form).getByLabelText('Name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(save);
    expect(await screen.findByRole('status', { name: 'Saved' })).toBeInTheDocument();
  });
});

describe('viewing a Pricing Plan', () => {
  it('offers Edit to those who may manage pricing', async () => {
    renderWith(admin, <PricingPlanViewScreen id="plan-pro" />);
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/pricing-plans/plan-pro/edit');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('shows an Operator no Edit link', async () => {
    renderWith(operator, <PricingPlanViewScreen id="plan-pro" />);
    expect(await screen.findByRole('region', { name: 'Details' })).toHaveTextContent('Pro');
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  });
});

describe('archiving a Pricing Plan', () => {
  it('names the Pricing Tables that show it before archiving', async () => {
    server.use(
      http.get('*/api/bff/internal/pricing-plans/plan-pro', () =>
        HttpResponse.json({ ...store.pricingPlans.find((p) => p.id === 'plan-pro'), pricingTables: [{ id: 't1', name: 'Home page' }] }),
      ),
    );
    const user = userEvent.setup();
    renderWith(admin, <PricingPlanEditorScreen id="plan-pro" />);
    await user.click(await screen.findByRole('button', { name: 'Archive…' }));

    const confirm = screen.getByRole('group', { name: 'Archive Pricing Plan' });
    expect(confirm).toHaveTextContent('Home page');
    await user.click(within(confirm).getByRole('button', { name: 'Archive Pricing Plan' }));
    await vi.waitFor(() => expect(store.pricingPlans.find((p) => p.id === 'plan-pro')?.status).toBe('ARCHIVED'));
  });

  it('shows feature lines as plain text', async () => {
    store.pricingPlans[0]!.features = [{ text: '<b>bold</b>', included: true }];
    renderWith(admin, <PricingPlanEditorScreen id={store.pricingPlans[0]!.id} />);
    expect(await screen.findByDisplayValue('<b>bold</b>')).toBeInTheDocument();
  });
});

describe('deleting a Pricing Plan', () => {
  it('asks first, and deletes only once confirmed', async () => {
    const user = userEvent.setup();
    renderWith(admin, <PricingPlanEditorScreen id="plan-pro" />);
    let requests = 0;
    server.use(
      http.delete('*/api/bff/internal/pricing-plans/plan-pro', () => {
        requests += 1;
        return HttpResponse.json({ deleted: true });
      }),
    );

    await user.click(await screen.findByRole('button', { name: 'Delete…' }));
    await user.click(within(screen.getByRole('group', { name: 'Delete Pricing Plan' })).getByRole('button', { name: 'Keep it' }));
    expect(requests).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Delete…' }));
    await user.click(screen.getByRole('button', { name: 'Delete Pricing Plan' }));
    await vi.waitFor(() => expect(requests).toBe(1));
  });
});

// How the API labels a writer that is not shown by their own name (ADR 0014).
const WRITERS = [
  ['an agent', 'Agent Cursor dev (created by Jane)'],
  ['a Super Admin', 'Super Admin (PayBridge)'],
] as const;

describe.each(WRITERS)('a Pricing Plan changed by %s', (_who, label) => {
  const change = () => Object.assign(store.pricingPlans.find((p) => p.id === 'plan-pro')!.updatedBy, { name: 'Jane', label });
  const restore = () => Object.assign(store.pricingPlans.find((p) => p.id === 'plan-pro')!.updatedBy, { name: 'Dana Admin', label: null });
  beforeEach(change);
  afterEach(restore);

  it('says so in the list', async () => {
    renderWith(operator, <PricingPlansScreen />);
    const row = (await screen.findByRole('link', { name: 'Pro' })).closest('tr')!;
    expect(within(row).getByText(label)).toBeInTheDocument();
  });

  it('says so on the Pricing Plan', async () => {
    renderWith(operator, <PricingPlanEditorScreen id="plan-pro" />);
    expect(await screen.findByText(`Last changed by ${label}`)).toBeInTheDocument();
  });
});

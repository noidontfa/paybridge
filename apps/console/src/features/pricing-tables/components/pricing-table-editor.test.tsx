import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperatorProvider } from '@/features/auth/components/operator-provider';
import type { Operator } from '@/features/auth/utils/operator';
import { createHandlers } from '@/mocks/handlers';
import { seedPricingPlans } from '@/mocks/pricing-plans';
import { seedPricingTables } from '@/mocks/pricing-tables';
import { MockStore } from '@/mocks/store';
import { NewPricingTableScreen, PricingTableEditorScreen } from './pricing-table-editor';
import { PricingTablesScreen } from './pricing-tables-screen';
import { PricingTableViewScreen } from './pricing-table-view';
import { chooseOption } from '@/test/select';
import { inPreview } from '@/test/in-preview';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const store = new MockStore(new Date('2026-11-25T03:00:00.000Z'));
const server = setupServer(...createHandlers({ baseUrl: '*/api/bff', store }));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  seedPricingPlans(store);
  seedPricingTables(store);
});
afterEach(() => {
  server.resetHandlers();
  store.pricingPlans.length = 0;
  store.pricingTables.length = 0;
  store.publishableKeys.length = 0;
  push.mockReset();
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
const admin: Operator = {
  id: 'u',
  name: 'Ana',
  permissions: ['pricing:view', 'pricing:manage', 'publishable-keys:manage'],
};
const operator: Operator = { id: 'o', name: 'Olu', permissions: ['pricing:view'] };

function addKey() {
  store.publishableKeys.push({
    id: 'pk-1',
    label: 'Website',
    key: 'pb_pk_test_123',
    allowedOrigins: ['https://shop.example'],
    createdAt: store.now.toISOString(),
    updatedAt: store.now.toISOString(),
    revokedAt: null,
    createdBy: { name: 'Ana', role: 'ORGANIZATION_ADMIN', label: null },
    updatedBy: { name: 'Ana', role: 'ORGANIZATION_ADMIN', label: null },
  });
}

describe('Pricing Tables for an Operator', () => {
  it('lists them with their Pricing Plans, without the New Pricing Table link', async () => {
    renderWith(operator, <PricingTablesScreen />);
    const row = (await screen.findByRole('link', { name: 'Home page pricing' })).closest('tr')!;
    expect(await within(row).findByText(/Pro \(recommended\)/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New Pricing Table' })).not.toBeInTheDocument();
  });

  it('shows a Pricing Table read-only in the editor', async () => {
    renderWith(operator, <PricingTableEditorScreen id="table-home" />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    expect(within(form).getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete…' })).not.toBeInTheDocument();
  });
});

describe('editing a Pricing Table', () => {
  it('has Save changes above the fields, and saves from there', async () => {
    const user = userEvent.setup();
    renderWith(admin, <PricingTableEditorScreen id="table-home" />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    const save = within(form).getByRole('button', { name: 'Save changes' });
    expect(save.compareDocumentPosition(within(form).getByLabelText('Name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(save);
    expect(await screen.findByRole('status', { name: 'Saved' })).toBeInTheDocument();
  });
});

describe('viewing a Pricing Table', () => {
  it('offers Edit to those who may manage pricing', async () => {
    renderWith(admin, <PricingTableViewScreen id="table-home" />);
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/pricing-tables/table-home/edit');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('shows an Operator no Edit link and no key picker', async () => {
    renderWith(operator, <PricingTableViewScreen id="table-home" />);
    expect(await screen.findByRole('region', { name: 'Embed' })).toHaveTextContent('An Organization Admin can copy the snippet');
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  });
});

describe('the preview', () => {
  const planNames = (cards: HTMLElement[]) => cards.map((c) => c.getAttribute('aria-label'));

  it('draws the cards in order, recommended badge, archived not buyable, in the language', async () => {
    renderWith(admin, <PricingTableEditorScreen id="table-home" />);
    const preview = await screen.findByRole('region', { name: 'Preview' });
    const cards = inPreview(preview).getAllByRole('article', { name: /Basic|Pro|Legacy Starter/ });
    expect(planNames(cards)).toEqual(['Basic', 'Pro', 'Legacy Starter']);
    expect(inPreview(cards[1]!).getByText('Khuyên dùng')).toBeInTheDocument();
    expect(inPreview(cards[0]!).getByRole('button', { name: 'Mua ngay' })).toBeEnabled();
    expect(inPreview(cards[2]!).getByRole('button', { name: 'Mua ngay' })).toBeDisabled();
    expect(inPreview(cards[2]!).getByText('Hiện chưa thể thanh toán')).toBeInTheDocument();
  });

  it('draws the card a Customer sees, apart from the Console’s styles, and cannot buy', async () => {
    const user = userEvent.setup();
    store.pricingPlans.find((plan) => plan.id === 'plan-basic')!.description = 'For one person';
    renderWith(admin, <PricingTableViewScreen id="table-home" />);
    const preview = await screen.findByRole('region', { name: 'Preview' });
    // Nothing of a card is in the Console's own document, where its styles would reach.
    expect(within(preview).queryByRole('article')).not.toBeInTheDocument();
    const card = inPreview(preview).getByRole('article', { name: 'Basic' });
    const description = inPreview(card).getByText('For one person');
    const price = inPreview(card).getByText(/99\.000/);
    expect(description.compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const buy = inPreview(card).getByRole('button', { name: 'Mua ngay' });
    expect(buy).toHaveAttribute('tabindex', '-1');
    await user.click(buy);
    expect(push).not.toHaveBeenCalled();
    expect(card).not.toHaveTextContent(/gateway/i);
  });

  it('follows the form as it changes', async () => {
    const user = userEvent.setup();
    renderWith(admin, <PricingTableEditorScreen id="table-home" />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    await chooseOption(user, within(form).getByLabelText('Language'), 'English');
    await chooseOption(user, within(form).getByLabelText('Theme'), 'Dark');
    await user.click(within(form).getByRole('button', { name: 'Move Pro left' }));
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(preview).toHaveAttribute('data-theme', 'dark');
    expect(inPreview(preview).getByText('Recommended')).toBeInTheDocument();
    const cards = inPreview(preview).getAllByRole('article', { name: /Basic|Pro|Legacy Starter/ });
    expect(planNames(cards)).toEqual(['Pro', 'Basic', 'Legacy Starter']);
  });

  it('says so when there is no Pricing Plan, and draws the card once there is one', async () => {
    const user = userEvent.setup();
    renderWith(admin, <NewPricingTableScreen />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).getByText('Pick a Pricing Plan to see its card.')).toBeInTheDocument();
    await user.click(within(form).getByRole('checkbox', { name: /^Pro/ }));
    expect(inPreview(preview).getByRole('article', { name: 'Pro' })).toBeInTheDocument();
    expect(within(preview).queryByText('Pick a Pricing Plan to see its card.')).not.toBeInTheDocument();
  });
});

describe('the snippet', () => {
  it('uses a chosen Publishable Key and the Pricing Table id', async () => {
    addKey();
    renderWith(admin, <PricingTableViewScreen id="table-home" />);
    const snippet = await screen.findByLabelText('Snippet');
    expect(snippet).toHaveTextContent('data-key="pb_pk_test_123"');
    expect(snippet).toHaveTextContent('data-table="table-home"');
    expect(snippet).toHaveTextContent('/v1/paybridge.js');
    expect(screen.getByRole('button', { name: 'Copy snippet' })).toBeInTheDocument();
    expect(screen.getByText('data-customer-ref')).toBeInTheDocument();
  });

  it('asks for a Publishable Key when there is none', async () => {
    renderWith(admin, <PricingTableViewScreen id="table-home" />);
    expect(await screen.findByText(/No Publishable Key yet/)).toBeInTheDocument();
  });
});

describe('creating a Pricing Table', () => {
  it('has the Create button above the fields', async () => {
    renderWith(admin, <NewPricingTableScreen />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    const create = within(form).getByRole('button', { name: 'Create Pricing Table' });
    expect(create.compareDocumentPosition(within(form).getByLabelText('Name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('allows at most three Pricing Plans and sends them in order', async () => {
    store.pricingPlans.push({ ...store.pricingPlans[0]!, id: 'plan-team', name: 'Team' });
    const user = userEvent.setup();
    renderWith(admin, <NewPricingTableScreen />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    await user.type(within(form).getByLabelText('Name'), 'Promo');
    await user.click(within(form).getByRole('checkbox', { name: /^Pro/ }));
    await user.click(within(form).getByRole('checkbox', { name: /^Basic/ }));
    await user.click(within(form).getByRole('checkbox', { name: /^Team/ }));
    expect(within(form).getByRole('checkbox', { name: /^Legacy Starter/ })).toBeDisabled();
    await chooseOption(user, within(form).getByLabelText('Recommended'), 'Basic');
    await user.click(within(form).getByRole('button', { name: 'Create Pricing Table' }));

    await vi.waitFor(() => expect(push).toHaveBeenCalled());
    const created = store.pricingTables.find((t) => t.name === 'Promo')!;
    expect(created).toMatchObject({ planIds: ['plan-pro', 'plan-basic', 'plan-team'], recommendedPlanId: 'plan-basic' });
  });

  it('shows the API refusal', async () => {
    const user = userEvent.setup();
    renderWith(admin, <NewPricingTableScreen />);
    const form = await screen.findByRole('form', { name: 'Pricing Table' });
    await user.type(within(form).getByLabelText('Name'), 'Empty');
    await user.click(within(form).getByRole('button', { name: 'Create Pricing Table' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('planIds');
  });
});

// How the API labels a writer that is not shown by their own name (ADR 0014).
const WRITERS = [
  ['an agent', 'Agent Cursor dev (created by Jane)'],
  ['a Super Admin', 'Super Admin (PayBridge)'],
] as const;

describe.each(WRITERS)('a Pricing Table changed by %s', (_who, label) => {
  beforeEach(() => {
    const table = store.pricingTables[0]!;
    table.updatedBy = { ...table.updatedBy, name: 'Jane', label };
  });

  it('says so in the list', async () => {
    renderWith(operator, <PricingTablesScreen />);
    const row = (await screen.findByRole('link', { name: 'Home page pricing' })).closest('tr')!;
    expect(within(row).getByText(label)).toBeInTheDocument();
  });

  it('says so on the Pricing Table', async () => {
    renderWith(operator, <PricingTableEditorScreen id="table-home" />);
    expect(await screen.findByText(`Last changed by ${label}`)).toBeInTheDocument();
  });
});

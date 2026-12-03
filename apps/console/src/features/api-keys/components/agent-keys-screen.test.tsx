import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { OperatorProvider } from '@/features/auth/components/operator-provider';
import type { Operator } from '@/features/auth/utils/operator';
import { ModeContext } from '@/features/mode/hooks/use-mode';
import type { Mode } from '@/features/mode/utils/mode';
import { createModeHandlers } from '@/mocks/handlers';
import { MockStore } from '@/mocks/store';
import { ApiKeysScreen } from './api-keys-screen';

vi.mock('next/navigation', async () => await import('@/test/fake-navigation'));

const now = new Date('2026-11-25T03:00:00.000Z');
const stores = { live: new MockStore(now), test: new MockStore(now) };
const server = setupServer(
  // The BFF adds `X-Mode` from the Console's Mode; screen tests have no BFF.
  ...createModeHandlers({ baseUrl: '*/api/bff', stores }),
);
let mode: Mode = 'test';
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:start', ({ request }) => request.headers.set('x-mode', mode));
});
afterEach(() => {
  mode = 'test';
  stores.live.apiKeys.length = 0;
  stores.test.apiKeys.length = 0;
});
afterAll(() => server.close());

function renderScreen(shown: Mode = 'test', operator: Operator = admin) {
  mode = shown;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OperatorProvider operator={operator}>
        <ModeContext.Provider value={shown}>
          <ApiKeysScreen />
        </ModeContext.Provider>
      </OperatorProvider>
    </QueryClientProvider>,
  );
}
const admin: Operator = { id: 'u', name: 'Ana', permissions: ['payments:view', 'api-keys:manage'] };

async function openAgentForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Create Agent key' }));
  return screen.getByRole('form', { name: 'Create Agent key' });
}

describe('creating an Agent key', () => {
  it('shows the fixed Permissions read-only, asks for a label, and offers no Mode choice', async () => {
    const user = userEvent.setup();
    renderScreen();

    const form = await openAgentForm(user);

    const permissions = await within(form).findByRole('list', { name: 'Agent key Permissions' });
    expect(within(permissions).getByText('pricing:manage')).toBeInTheDocument();
    expect(within(permissions).getByText('payments:view')).toBeInTheDocument();
    expect(within(permissions).queryByText('reviews:resolve')).not.toBeInTheDocument();
    expect(within(form).getByLabelText('Agent key label')).toBeInTheDocument();
    expect(within(form).getAllByRole('textbox')).toHaveLength(1);
    for (const role of ['checkbox', 'radio', 'combobox', 'switch']) {
      expect(within(form).queryByRole(role)).not.toBeInTheDocument();
    }
    expect(form).toHaveTextContent('Test Mode');
    expect(form).toHaveTextContent('90 days');
  });

  it('shows the full key once with a copy button, then lists kind, creator and expiry', async () => {
    const user = userEvent.setup();
    renderScreen();
    const form = await openAgentForm(user);

    await user.type(within(form).getByLabelText('Agent key label'), 'Cursor agent');
    await user.click(within(form).getByRole('button', { name: 'Create Agent key' }));

    const banner = await screen.findByRole('status', { name: 'New API Key' });
    const full = banner.querySelector('code')!.textContent!;
    expect(full).toMatch(/^pb_test_/);
    expect(within(banner).getByRole('button', { name: 'Copy API Key' })).toBeInTheDocument();
    const row = (await screen.findByText('Cursor agent')).closest('tr')!;
    expect(within(row).getByText('Agent')).toBeInTheDocument();
    expect(within(row).getByText('Mock Admin')).toBeInTheDocument();
    const created = stores.test.apiKeys[0]!;
    expect(Date.parse(created.expiresAt!) - Date.parse(created.createdAt)).toBe(90 * 24 * 60 * 60 * 1000);
    expect(row).toHaveTextContent(new Date(created.expiresAt!).toLocaleDateString());
    expect(row).toHaveTextContent('Active');

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText(full)).not.toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Create Agent key' })).not.toBeInTheDocument();
  });

  it('gives the MCP configuration with the new key, ready to copy, until Done', async () => {
    const user = userEvent.setup();
    renderScreen();
    const form = await openAgentForm(user);
    await user.type(within(form).getByLabelText('Agent key label'), 'Cursor agent');
    await user.click(within(form).getByRole('button', { name: 'Create Agent key' }));

    const banner = await screen.findByRole('status', { name: 'New API Key' });
    const key = banner.querySelector('code')!.textContent!;
    const config = within(banner).getByLabelText('MCP configuration').textContent!;
    expect(JSON.parse(config).mcpServers.paybridge.headers.Authorization).toBe(`Bearer ${key}`);
    expect(within(banner).getByLabelText('Claude Code command')).toHaveTextContent(key);
    expect(within(banner).getByRole('link', { name: 'Set up the MCP server' })).toHaveAttribute('href', '/docs/ai-agents');
    await user.click(within(banner).getByRole('button', { name: 'Copy MCP configuration' }));
    expect(await navigator.clipboard.readText()).toBe(config);

    await user.click(within(banner).getByRole('button', { name: 'Done' }));
    expect(screen.queryByLabelText('MCP configuration')).not.toBeInTheDocument();
  });

  it('gives no MCP configuration with a Payments key', async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.type(await screen.findByLabelText('Label'), 'Billing');
    await user.click(screen.getByRole('button', { name: 'Create API Key' }));

    await screen.findByRole('status', { name: 'New API Key' });
    expect(screen.queryByLabelText('MCP configuration')).not.toBeInTheDocument();
  });

  it('is not offered in Live Mode', async () => {
    renderScreen('live');

    expect(await screen.findByText(/Agent keys work in Test Mode only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create Agent key' })).not.toBeInTheDocument();
  });

  it('is not offered to a User without the Permission', () => {
    renderScreen('test', { id: 'u', name: 'Ola', permissions: ['payments:view'] });

    expect(screen.queryByRole('button', { name: 'Create Agent key' })).not.toBeInTheDocument();
  });
});

describe('the API Keys list', () => {
  it('tells the kinds apart, and shows an expired Agent key as expired', async () => {
    const base = { prefix: 'pb_test_abcdefgh', createdBy: null, createdAt: '2026-01-01T00:00:00.000Z', lastUsedAt: null, revokedAt: null };
    stores.test.apiKeys.push(
      { ...base, id: 'key-1', label: 'Server', kind: 'PAYMENTS', expiresAt: null },
      { ...base, id: 'key-2', label: 'Old agent', kind: 'AGENT', expiresAt: '2026-04-01T00:00:00.000Z' },
    );

    renderScreen();

    const server = (await screen.findByText('Server')).closest('tr')!;
    expect(within(server).getByText('Payments')).toBeInTheDocument();
    expect(within(server).getByText('Active')).toBeInTheDocument();
    const agent = screen.getByText('Old agent').closest('tr')!;
    expect(within(agent).getByText('Agent')).toBeInTheDocument();
    expect(within(agent).getByText('Expired')).toBeInTheDocument();
  });
});

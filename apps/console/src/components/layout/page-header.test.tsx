import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SidebarProvider } from '@/components/ui/sidebar';
import { PageHeader } from './page-header';

vi.mock('next/navigation', () => ({ usePathname: () => '/exceptions' }));

describe('page header', () => {
  it('shows a breadcrumb for the current page and its title', () => {
    render(
      <SidebarProvider>
        <PageHeader title="Exceptions" description="Reviews that need an Operator." />
      </SidebarProvider>,
    );
    const crumbs = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(crumbs).toHaveTextContent('PayBridge Console');
    expect(crumbs).toHaveTextContent('Payments');
    expect(crumbs.querySelector('[aria-current="page"]')).toHaveTextContent('Exceptions');
    expect(screen.getByRole('heading', { level: 1, name: 'Exceptions' })).toBeInTheDocument();
  });

  it('links the parent page between the section and the current one', () => {
    render(
      <SidebarProvider>
        <PageHeader title="Edit" current="Edit" parent={{ title: 'Details', url: '/exceptions/one' }} />
      </SidebarProvider>,
    );
    expect(screen.getByRole('link', { name: 'Details' })).toHaveAttribute('href', '/exceptions/one');
  });

  it('carries the Mode toggle on every page', () => {
    render(
      <SidebarProvider>
        <PageHeader title="Exceptions" />
      </SidebarProvider>,
    );
    expect(screen.getByRole('banner')).toContainElement(screen.getByRole('switch', { name: 'Test mode' }));
  });
});

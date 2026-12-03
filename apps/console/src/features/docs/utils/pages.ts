/**
 * The docs page list: the single source of truth for the Docs area. It drives
 * the table of contents, the previous/next links, the route check and the
 * integrity test (`pages.test.ts`).
 *
 * To add a page:
 *   1. write `src/features/docs/content/<content>.mdx` (the Step, Screenshot,
 *      Callout and Snippet components need no import);
 *   2. add one entry below, in reading order.
 * Nothing else changes.
 */

/** Where the MDX files live, relative to the Console app folder. */
export const DOCS_CONTENT_DIR = 'src/features/docs/content';

/** The Permission that opens Docs: Organization Admins and Super Admins hold it, Operators do not. */
export const DOCS_PERMISSION = 'api-keys:manage';

export interface DocsPage {
  /** The part of the route after `/docs`; empty for the overview. */
  slug: string;
  title: string;
  /** The heading it sits under in the table of contents. */
  group: string;
  /** One line, shown under the page title. */
  description: string;
  /** The MDX file name, without `.mdx`, inside `DOCS_CONTENT_DIR`. */
  content: string;
  /** A Permission needed on top of `DOCS_PERMISSION`; people without it get neither the page nor its place in the contents. */
  permission?: string;
}

export const DOCS_PAGES: readonly DocsPage[] = [
  {
    slug: '',
    title: 'Overview',
    group: 'Start here',
    description: 'How a Payment moves from your page to your Webhook Endpoint, and where each piece lives in the Console.',
    content: 'overview',
  },
  {
    slug: 'quickstart',
    title: 'Quickstart',
    group: 'Start here',
    description: 'From an empty Organization to a paid Payment in Test Mode with Embedded Checkout and the Test Gateway.',
    content: 'quickstart',
  },
  {
    slug: 'reference/checkout',
    title: 'Checkout',
    group: 'Reference: Checkout',
    description: 'Pricing Plans and Pricing Tables: archiving, copying to Live and deleting.',
    content: 'reference-checkout',
  },
  {
    slug: 'reference/settings',
    title: 'Settings',
    group: 'Reference: Settings',
    description: 'Users, Invitations, API Keys, Publishable Keys, Gateway Connections and Webhook Endpoints.',
    content: 'reference-settings',
  },
  {
    slug: 'reference/payments',
    title: 'Payments',
    group: 'Reference: Payments',
    description: 'Every Payment in the current Mode, and what you can read on one.',
    content: 'reference-payments',
  },
  {
    slug: 'reference/exceptions',
    title: 'Exceptions',
    group: 'Reference: Payments',
    description: 'Exceptions are Reviews: why one opens and how an Operator resolves it.',
    content: 'reference-exceptions',
  },
  {
    slug: 'reference/gateways',
    title: 'Gateways',
    group: 'Reference: Payments',
    description: 'The PaymentGateways PayBridge supports.',
    content: 'reference-gateways',
  },
  {
    slug: 'reference/callbacks',
    title: 'Callbacks',
    group: 'Reference: Developers',
    description: 'What PaymentGateways sent to PayBridge, as opposed to Webhooks.',
    content: 'reference-callbacks',
  },
  {
    slug: 'reference/webhook-deliveries',
    title: 'Webhook deliveries',
    group: 'Reference: Developers',
    description: 'Every Webhook PayBridge sent to your Webhook Endpoints, and how to resend one.',
    content: 'reference-webhook-deliveries',
  },
  {
    slug: 'reference/events',
    title: 'Events',
    group: 'Reference: Developers',
    description: 'The Payment Events PayBridge emitted.',
    content: 'reference-events',
  },
  {
    slug: 'reference/audit-log',
    title: 'Audit log',
    group: 'Reference: Developers',
    description: 'Every status change, its trigger and who made it.',
    content: 'reference-audit-log',
  },
  {
    slug: 'api-integration',
    title: 'API integration',
    group: 'Guides',
    description: 'Create Payments from your own server, send the Customer to pay, and trust the result only from a verified Webhook.',
    content: 'api-integration',
  },
  {
    slug: 'ai-agents',
    title: 'AI agents (MCP)',
    group: 'Guides',
    description: 'Set up the PayBridge MCP server and connect an AI coding agent to your Test Mode.',
    content: 'ai-agents',
  },
  {
    slug: 'go-live',
    title: 'Go live',
    group: 'Guides',
    description: 'Move from Test to Live: a real Gateway Connection, Live keys, and your Pricing Plans copied across.',
    content: 'go-live',
  },
  {
    slug: 'roles',
    title: 'Roles and Permissions',
    group: 'Settings',
    description: 'What a Super Admin, an Organization Admin and an Operator can each do in the Console.',
    content: 'roles',
  },
  {
    slug: 'platform',
    title: 'Platform',
    group: 'Platform',
    description: 'For Super Admins: create and suspend Organizations, and manage the people who run PayBridge.',
    content: 'platform',
    permission: 'organizations:manage',
  },
  {
    slug: 'refunds',
    title: 'Refunds',
    group: 'Payments',
    description: 'Refunds are coming soon. What exists today and what to do in the meantime.',
    content: 'refunds',
  },
  {
    slug: 'concepts',
    title: 'Concepts',
    group: 'Concepts',
    description: 'The words PayBridge uses, and exactly what each one means.',
    content: 'concepts',
  },
];

/**
 * The pages a person may see. `permissions` undefined means the Console does
 * not know any (mock mode's all-allowed identity), which sees everything, as
 * `useCan` does.
 */
export function visiblePages(pages: readonly DocsPage[], permissions: readonly string[] | undefined): DocsPage[] {
  return pages.filter((page) => !page.permission || !permissions || permissions.includes(page.permission));
}

export function docsHref(slug: string): string {
  return slug ? `/docs/${slug}` : '/docs';
}

/** The page for the route segments after `/docs`, if the list has one. */
export function findDocsPage(pages: readonly DocsPage[], segments: readonly string[] = []): DocsPage | undefined {
  const slug = segments.join('/');
  return pages.find((page) => page.slug === slug);
}

export function neighbours(
  pages: readonly DocsPage[],
  slug: string,
): { previous: DocsPage | undefined; next: DocsPage | undefined } {
  const index = pages.findIndex((page) => page.slug === slug);
  return { previous: pages[index - 1], next: pages[index + 1] };
}

/** The pages grouped for the table of contents, in list order. */
export function groupPages(pages: readonly DocsPage[]): { group: string; pages: DocsPage[] }[] {
  const groups: { group: string; pages: DocsPage[] }[] = [];
  for (const page of pages) {
    const existing = groups.find((g) => g.group === page.group);
    if (existing) existing.pages.push(page);
    else groups.push({ group: page.group, pages: [page] });
  }
  return groups;
}

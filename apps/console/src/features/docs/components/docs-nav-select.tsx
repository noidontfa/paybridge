import { ChevronsUpDownIcon } from 'lucide-react';
import Link from 'next/link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DOCS_PAGES, docsHref, findDocsPage, groupPages, visiblePages } from '../utils/pages';

/** The table of contents as a dropdown menu, for narrow screens. */
export function DocsNavSelect({ currentSlug, permissions }: { currentSlug: string; permissions?: readonly string[] }) {
  const pages = visiblePages(DOCS_PAGES, permissions);
  const current = findDocsPage(pages, currentSlug.split('/'));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Docs pages"
        className="flex min-h-control w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 text-sm hover:border-foreground"
      >
        <span className="truncate">{current?.title ?? 'Docs'}</span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-96">
        {groupPages(pages).map(({ group, pages: groupPagesList }, index) => (
          <DropdownMenuGroup key={group}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{group}</DropdownMenuLabel>
            {groupPagesList.map((page) => (
              <DropdownMenuItem
                key={page.slug}
                render={<Link href={docsHref(page.slug)} />}
                className={page.slug === currentSlug ? 'bg-muted font-semibold shadow-indicator' : undefined}
              >
                {page.title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

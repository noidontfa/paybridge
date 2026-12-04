import Link from 'next/link';
import { DOCS_PAGES, docsHref, groupPages, visiblePages } from '../utils/pages';

/** The table of contents: every page in the list, grouped, with the current one marked. */
export function DocsNav({ currentSlug, permissions }: { currentSlug: string; permissions?: readonly string[] }) {
  return (
    <nav aria-label="Docs contents" className="space-y-4 text-sm">
      {groupPages(visiblePages(DOCS_PAGES, permissions)).map(({ group, pages }) => (
        <div key={group}>
          <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{group}</p>
          <ul className="space-y-0.5">
            {pages.map((page) => {
              const current = page.slug === currentSlug;
              return (
                <li key={page.slug}>
                  <Link
                    href={docsHref(page.slug)}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-control-sm items-center rounded-md px-3 py-1 hover:bg-muted ${current ? 'bg-muted font-semibold shadow-indicator' : ''}`}
                  >
                    {page.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

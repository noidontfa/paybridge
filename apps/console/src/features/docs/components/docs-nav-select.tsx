'use client';

import { useRouter } from 'next/navigation';
import { DOCS_PAGES, docsHref, groupPages, visiblePages } from '../utils/pages';

/** The table of contents as a dropdown, for narrow screens. */
export function DocsNavSelect({ currentSlug, permissions }: { currentSlug: string; permissions?: readonly string[] }) {
  const router = useRouter();
  return (
    <select
      aria-label="Docs pages"
      value={currentSlug}
      onChange={(event) => router.push(docsHref(event.target.value))}
      className="h-9 w-full rounded-lg border bg-background px-2 text-sm"
    >
      {groupPages(visiblePages(DOCS_PAGES, permissions)).map(({ group, pages }) => (
        <optgroup key={group} label={group}>
          {pages.map((page) => (
            <option key={page.slug} value={page.slug}>
              {page.title}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

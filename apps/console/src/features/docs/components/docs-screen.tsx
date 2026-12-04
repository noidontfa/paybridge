import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/page-header';
import { getSessionOperator } from '@/server/session-user';
import { DOCS_PAGES, docsHref, findDocsPage, neighbours, visiblePages } from '../utils/pages';
import { DocsNav } from './docs-nav';
import { DocsNavSelect } from './docs-nav-select';

/** One docs page: its table of contents, its MDX content and the previous/next links. */
export async function DocsScreen({ segments }: { segments?: string[] }) {
  // A page with its own Permission is as good as absent to people without it.
  const permissions = (await getSessionOperator())?.permissions;
  const pages = visiblePages(DOCS_PAGES, permissions);
  const page = findDocsPage(pages, segments);
  if (!page) notFound();
  // The extension must be in the string for the bundler to find the files.
  const { default: Content } = await import(`../content/${page.content}.mdx`);
  const { previous, next } = neighbours(pages, page.slug);
  return (
    <>
      <PageHeader title={page.title} description={page.description} />
      <div className="grid grid-cols-1 gap-6 px-4 pb-8 md:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="md:sticky md:top-4 md:self-start">
          <div className="md:hidden">
            <DocsNavSelect currentSlug={page.slug} permissions={permissions} />
          </div>
          <div className="hidden rounded-xl border p-3 md:block">
            <DocsNav currentSlug={page.slug} permissions={permissions} />
          </div>
        </aside>
        <article className="min-w-0 wrap-break-word rounded-xl border p-4 [counter-reset:docs-step] md:p-6">
          <Content />
          <nav aria-label="Previous and next" className="mt-10 flex justify-between gap-4 border-t pt-4 text-sm">
            {previous ? (
              <Link href={docsHref(previous.slug)} className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
                <ArrowLeftIcon aria-hidden className="size-4" />
                {previous.title}
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={docsHref(next.slug)} className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
                {next.title}
                <ArrowRightIcon aria-hidden className="size-4" />
              </Link>
            )}
          </nav>
        </article>
      </div>
    </>
  );
}

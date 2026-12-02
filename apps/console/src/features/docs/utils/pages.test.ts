import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS_CONTENT_DIR, DOCS_PAGES, docsHref, findDocsPage, neighbours, visiblePages, type DocsPage } from './pages';

const page = (slug: string): DocsPage => ({ slug, title: slug, group: 'Start', description: slug, content: slug || 'overview' });

describe('the docs page list', () => {
  it.each(DOCS_PAGES.map((p) => [p.slug || '(overview)', p.content]))('has a content file for %s', (_name, content) => {
    expect(existsSync(path.join(process.cwd(), DOCS_CONTENT_DIR, `${content}.mdx`))).toBe(true);
  });

  it('has unique slugs and starts with the overview', () => {
    const slugs = DOCS_PAGES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs[0]).toBe('');
  });

  it('maps a slug to its route and back', () => {
    expect(docsHref('')).toBe('/docs');
    expect(docsHref('quickstart')).toBe('/docs/quickstart');
    expect(findDocsPage(DOCS_PAGES, [])?.slug).toBe('');
    expect(findDocsPage(DOCS_PAGES, ['nope'])).toBeUndefined();
  });

  it('gives each page its previous and next page, in list order', () => {
    const pages = [page(''), page('a'), page('b')];
    expect(neighbours(pages, 'a')).toEqual({ previous: pages[0], next: pages[2] });
    expect(neighbours(pages, '')).toEqual({ previous: undefined, next: pages[1] });
    expect(neighbours(pages, 'b')).toEqual({ previous: pages[1], next: undefined });
  });

  it('hides a page that needs a Permission from people without it, everything for the all-allowed mock identity', () => {
    const platform = { ...page('platform'), permission: 'organizations:manage' };
    const pages = [page(''), platform];
    expect(visiblePages(pages, ['api-keys:manage'])).toEqual([pages[0]]);
    expect(visiblePages(pages, ['organizations:manage'])).toEqual(pages);
    expect(visiblePages(pages, undefined)).toEqual(pages);
  });

  it('gives the previous and next page from the visible pages only', () => {
    const pages = [page(''), { ...page('platform'), permission: 'organizations:manage' }, page('concepts')];
    expect(neighbours(visiblePages(pages, []), 'concepts').previous).toBe(pages[0]);
  });

  it('gates the Platform page on organizations:manage', () => {
    expect(DOCS_PAGES.find((p) => p.slug === 'platform')?.permission).toBe('organizations:manage');
  });
});

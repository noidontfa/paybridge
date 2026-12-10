import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The Console's Docs as the Console Assistant reads them: a snapshot written by
 * `scripts/docs-snapshot.ts` from the Console's MDX, kept in `docs/snapshot.json`.
 * Docs open for every Role; a page with a `permission` (Platform) shows only to
 * the Roles that hold it, as in the Console.
 */
export interface DocsSection {
  /** `intro` for the text before the first heading, else the heading as a slug. */
  readonly id: string;
  readonly heading: string;
  readonly text: string;
}

export interface DocsPage {
  /** The Console route after `/docs/` (`overview` for `/docs`). */
  readonly page: string;
  readonly title: string;
  readonly description: string;
  readonly permission?: string;
  readonly sections: readonly DocsSection[];
}

export interface DocsSnapshot {
  readonly source: string;
  readonly pages: readonly DocsPage[];
}

export type Role = 'OPERATOR' | 'ORGANIZATION_ADMIN' | 'SUPER_ADMIN';

/** Page Permissions beyond the Docs one, and the Roles that hold them (the API's Role table). */
const PAGE_PERMISSION_ROLES: Record<string, readonly Role[]> = {
  'organizations:manage': ['SUPER_ADMIN'],
};

export const DOCS_SNAPSHOT_PATH = join(import.meta.dirname, '../docs/snapshot.json');

let cached: DocsSnapshot | undefined;
export function docsSnapshot(): DocsSnapshot {
  cached ??= JSON.parse(readFileSync(DOCS_SNAPSHOT_PATH, 'utf8')) as DocsSnapshot;
  return cached;
}

export function visibleDocs(role: Role, snapshot = docsSnapshot()): DocsPage[] {
  return snapshot.pages.filter((p) => !p.permission || (PAGE_PERMISSION_ROLES[p.permission] ?? ['SUPER_ADMIN']).includes(role));
}

/** The citation of a section: `docs:<page>#<section>`. */
export const docsCitation = (page: string, section: string) => `docs:${page}#${section}`;

/** Table of contents for the prompt: each page with its description and section ids. */
export function docsContents(role: Role): string {
  return visibleDocs(role)
    .map((p) => {
      const sections = p.sections.map((s) => (s.id === 'intro' ? 'intro' : `${s.id} (${s.heading})`)).join('; ');
      return `- ${p.page}: ${p.title}. ${p.description} Sections: ${sections}`;
    })
    .join('\n');
}

const renderPage = (p: DocsPage, sections = p.sections) =>
  [`# ${p.title} (page ${p.page})`, ...sections.map((s) => `## [${s.id}] ${s.heading || 'Introduction'}\n\n${s.text}`)].join('\n\n');

/** Every page this Role may read, for an Assistant Version that puts the docs in its prompt. */
export function docsFullText(role: Role): string {
  return visibleDocs(role).map((p) => renderPage(p)).join('\n\n---\n\n');
}

/** One page, or one section of it, or undefined when this Role cannot see it. */
export function readDocs(role: Role, page: string, section?: string): string | undefined {
  const p = visibleDocs(role).find((x) => x.page === page);
  if (!p) return undefined;
  if (!section) return renderPage(p);
  const s = p.sections.find((x) => x.id === section);
  return s ? renderPage(p, [s]) : undefined;
}
